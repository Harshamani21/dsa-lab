/*
 * WHAT THIS FILE DOES
 *   The heart of DSA Lab: a tracing interpreter. It executes the program tree one
 *   statement at a time and records every step for the visualization.
 *
 * HOW IT WORKS
 *   - Values: numbers, chars and booleans are stored directly; arrays, vectors,
 *     lists, strings, stacks and queues are objects with an id, so the visualizer
 *     can follow the same array as it changes.
 *   - Each meaningful action (declare, assign, check a condition, loop, call,
 *     return, print, read input) is saved as a Step with a snapshot of all frames and
 *     objects and the events that happened (compare, read, write, swap ...).
 *   - Swaps written with a temp variable are detected and shown as one swap.
 *   - Language rules come from flags: Python (dynamic types, //, **, negative
 *     indexes, slicing, list methods), Java (references, String methods, Scanner,
 *     ArrayList/Stack/Queue) and C (printf/scanf). C++ is the default.
 *   - Errors are explained with context: which loop and which index went out of
 *     bounds, which variable was never given a value, why recursion never stops.
 *   - Safety limits stop endless loops, very deep recursion and huge outputs.
 *   - When input runs out in interactive mode it throws NeedInputSig, which pauses
 *     the run so the console can ask the user.
 */
import type {
  CallNode, Counters, Diagnostic, LoopInfo, ObjKind, SFrame, SObject, SValue, SVar, Step, StepKind, TraceEvent,
} from '../../engine/types';
import { typeToString, type Expr, type FuncDecl, type Lang, type Loc, type Program, type Stmt, type TypeSpec } from './ast';

// ---------------------------------------------------------------- limits
export const LIMITS = {
  maxSteps: 6000, // recorded (visualized) steps; execution continues past this without recording
  maxOps: 4_000_000, // total evaluation operations before "program took too long"
  maxLoopIter: 100_000, // iterations of ONE loop instance before we call it infinite
  maxDepth: 400, // recursion depth before we call it infinite recursion
};

// ---------------------------------------------------------------- runtime values
type NumT = 'int' | 'll' | 'double' | 'bool' | 'char';
interface Obj {
  id: number;
  kind: ObjKind;
  elem: TypeSpec;
  items: Val[];
  version: number;
  cache?: { version: number; s: SObject };
}
type Val =
  | { t: NumT; v: number }
  | { t: 'obj'; o: Obj }
  | { t: 'str'; v: string }
  | { t: 'void' }
  | { t: 'undef' }
  | { t: 'iter'; o: Obj; i: number }
  | { t: 'stream'; s: 'cout' | 'cin' }
  | { t: 'manip'; m: 'endl' | 'fixed' | 'prec'; n?: number }
  | { t: 'cmp'; name: 'greater' | 'less' };

type Box = { kind: 'var'; val: Val } | { kind: 'elem'; o: Obj; i: number };
interface Cell {
  name: string;
  type: TypeSpec;
  box: Box;
  isRef: boolean;
}
interface LoopCtx {
  node: Stmt;
  kind: LoopInfo['kind'];
  iter: number;
  header: string;
  watch: string[];
  history: Record<string, string[]>;
  first: Record<string, string>;
}
interface Frame {
  func: string;
  callId: number;
  scopes: Map<string, Cell>[];
  loops: LoopCtx[];
  line: number;
  fn?: FuncDecl;
  args: string[];
  globalNames?: Set<string>;
}

class BreakSig {}
class ContinueSig {}
class ReturnSig {
  constructor(public val: Val) {}
}
/** Thrown when the program needs more stdin in interactive mode (not an error). */
export class NeedInputSig {
  constructor(public target: string) {}
}
export class RuntimeErr extends Error {
  constructor(public diag: Diagnostic) {
    super(diag.title);
  }
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
const POINTER_NAMES = new Set(['low', 'high', 'mid', 'lo', 'hi', 'left', 'right', 'l', 'r', 'start', 'end', 'p', 'front', 'rear']);

const T = (name: string, args?: TypeSpec[]): TypeSpec => ({ name, args });
const INT: TypeSpec = T('int');
const isNum = (v: Val): v is { t: NumT; v: number } =>
  v.t === 'int' || v.t === 'll' || v.t === 'double' || v.t === 'bool' || v.t === 'char';

export function formatDouble(x: number, prec = 6, fixed = false): string {
  if (!isFinite(x)) return isNaN(x) ? 'nan' : x > 0 ? 'inf' : '-inf';
  if (fixed) return x.toFixed(prec);
  if (Number.isInteger(x) && Math.abs(x) < 1e6) return String(x);
  let s = x.toPrecision(prec);
  if (s.includes('e')) {
    let [m, e] = s.split('e');
    if (m.includes('.')) m = m.replace(/0+$/, '').replace(/\.$/, '');
    const en = Number(e);
    return `${m}e${en < 0 ? '-' : '+'}${String(Math.abs(en)).padStart(2, '0')}`;
  }
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s;
}

function charText(c: number): string {
  if (c === 0) return '\\0';
  if (c === 10) return '\\n';
  if (c === 32) return '␣';
  return String.fromCharCode(c);
}

// ---------------------------------------------------------------- interpreter
export class Interpreter {
  private funcs = new Map<string, FuncDecl>();
  private globals = new Map<string, Cell>();
  private frames: Frame[] = [];
  steps: Step[] = [];
  output = '';
  private inputPos = 0;
  ops = 0;
  private recording = true;
  truncated = false;
  private events: TraceEvent[] = [];
  private notes: string[] = [];
  private counters: Counters = { comparisons: 0, swaps: 0, writes: 0, calls: 0 };
  calls: CallNode[] = [];
  private nextObjId = 1;
  private nextCallId = 0;
  lastWrite: Record<number, Record<number, number>> = {};
  private indexVars = new Map<number, Set<string>>();
  warnings: Diagnostic[] = [];
  private warned = new Set<string>();
  private lastElemWrite?: { o: Obj; i: number; old: Val; neu: Val; op: number };
  private fixed = false;
  private precision = 6;
  private currentLine = 0;

  readonly lang: Lang;
  /** python & java: objects are references (no deep copy on assignment / by-value passing) */
  private readonly refSem: boolean;
  private readonly py: boolean;
  private readonly java: boolean;
  private readonly interactive: boolean;

  constructor(
    private prog: Program,
    private input: string,
    opts: { interactive?: boolean } = {},
  ) {
    for (const f of prog.funcs) this.funcs.set(f.name, f);
    this.lang = prog.lang ?? 'cpp';
    this.py = this.lang === 'python';
    this.java = this.lang === 'java';
    this.refSem = this.py || this.java;
    this.interactive = !!opts.interactive;
  }

  // ------------------------------------------------------------ helpers
  text(n: { loc: Loc }): string {
    const label = (n as { label?: string }).label;
    if (label) return label;
    return this.prog.src.slice(n.loc.start, n.loc.end).replace(/\s+/g, ' ');
  }
  /** user-facing language name used in messages */
  private get langName(): string {
    return { cpp: 'C++', c: 'C', java: 'Java', python: 'Python' }[this.lang];
  }
  private get frame(): Frame {
    return this.frames[this.frames.length - 1];
  }
  private tick(n = 1) {
    this.ops += n;
    if (this.ops > LIMITS.maxOps) {
      this.fail({
        category: 'infinite-loop',
        title: 'The program is taking too long to finish',
        doing: `It has executed more than ${LIMITS.maxOps.toLocaleString()} operations without finishing.`,
        should: 'Programs used for learning should finish within a few thousand steps. This usually means a loop or recursion never stops, or the input is very large.',
        hint: 'Use Step Forward to watch the first iterations and check that the loop variables move toward the exit condition.',
      });
    }
  }

  private fail(d: Omit<Diagnostic, 'severity'> & { line?: number }): never {
    const diag: Diagnostic = { severity: 'error', line: this.currentLine, ...d };
    // snapshot NOW, while every scope (loop variables, callee frames) is still alive
    this.recordError(diag);
    throw new RuntimeErr(diag);
  }
  errorRecorded = false;

  private warnOnce(key: string, d: Omit<Diagnostic, 'severity'>) {
    if (this.warned.has(key)) return;
    this.warned.add(key);
    this.warnings.push({ severity: 'warning', ...d });
  }

  private newObj(kind: ObjKind, elem: TypeSpec, items: Val[] = []): Obj {
    return { id: this.nextObjId++, kind, elem, items, version: 0 };
  }

  private makeString(s: string): Val {
    return { t: 'obj', o: this.newObj('string', T('char'), [...s].map((c) => ({ t: 'char', v: c.charCodeAt(0) }) as Val)) };
  }
  private strOf(v: Val): string | null {
    if (v.t === 'str') return v.v;
    if (v.t === 'obj' && v.o.kind === 'string') return v.o.items.map((c) => String.fromCharCode((c as { v: number }).v)).join('');
    return null;
  }

  fmt(v: Val, depth = 0): string {
    switch (v.t) {
      case 'int':
      case 'll':
        return String(v.v);
      case 'double':
        return this.refSem ? (Number.isInteger(v.v) ? `${v.v}.0` : String(v.v)) : formatDouble(v.v);
      case 'bool':
        return this.py ? (v.v ? 'True' : 'False') : v.v ? 'true' : 'false';
      case 'char':
        return `'${charText(v.v)}'`;
      case 'str':
        return JSON.stringify(v.v);
      case 'undef':
        return '?';
      case 'void':
        return this.py ? 'None' : 'void';
      case 'obj': {
        if (v.o.kind === 'string') return JSON.stringify(this.strOf(v));
        if (depth > 1) return '[…]';
        const items = v.o.items.slice(0, 12).map((x) => this.fmt(x, depth + 1));
        if (v.o.items.length > 12) items.push('…');
        return `[${items.join(', ')}]`;
      }
      case 'iter':
        return `iterator(${v.i})`;
      default:
        return v.t;
    }
  }

  private outText(v: Val): string {
    switch (v.t) {
      case 'int':
      case 'll':
        return String(v.v);
      case 'bool':
        return this.py ? (v.v ? 'True' : 'False') : this.java ? (v.v ? 'true' : 'false') : v.v ? '1' : '0';
      case 'char':
        return String.fromCharCode(v.v);
      case 'double':
        if (this.refSem) return Number.isInteger(v.v) ? `${v.v}.0` : String(v.v);
        return formatDouble(v.v, this.precision, this.fixed);
      case 'str':
        return v.v;
      case 'void':
        return this.py ? 'None' : '';
      case 'obj':
        if (v.o.kind === 'string') return this.strOf(v)!;
        if (this.py || (this.java && v.o.kind !== 'array')) return this.listText(v.o);
        if (this.java) {
          this.fail({
            category: 'compile',
            title: 'Printing an array directly does not show its elements in Java',
            doing: 'System.out.println(arr) prints something like [I@1b6d3586 (the array\'s memory identity), not the values.',
            should: 'Print the elements in a loop, or convert the array to text first.',
            hint: 'System.out.println(Arrays.toString(arr));',
          });
        }
        this.fail({
          category: 'compile',
          title: `cout cannot print a whole ${v.o.kind} directly`,
          doing: 'You are trying to print an entire array/vector with a single cout <<.',
          should: 'cout prints one value at a time. Print the elements in a loop.',
          hint: 'for (int i = 0; i < n; i++) cout << arr[i] << " ";',
        });
      // eslint-disable-next-line no-fallthrough
      case 'undef':
        return '?';
      default:
        return '';
    }
  }

  private listText(o: Obj): string {
    const q = this.py ? "'" : '';
    return `[${o.items
      .map((x) => (x.t === 'obj' && x.o.kind === 'string' ? `${q}${this.strOf(x)}${q}` : x.t === 'obj' ? this.listText(x.o) : this.outText(x)))
      .join(', ')}]`;
  }

  private num(v: Val, what: Expr): number {
    if (isNum(v)) return v.v;
    if (v.t === 'undef') this.uninitError(what);
    this.fail({
      category: 'compile',
      title: `\`${this.text(what)}\` is not a number`,
      line: what.loc.line,
      doing: `\`${this.text(what)}\` is a ${v.t === 'obj' ? v.o.kind : v.t}, but a number is needed here.`,
      hint: v.t === 'obj' ? 'To use one element of an array/vector/string, index it: arr[i]. For the length use .size().' : undefined,
    });
  }

  private truthy(v: Val, what: Expr): boolean {
    if (this.py) {
      if (v.t === 'obj') return v.o.items.length > 0;
      if (v.t === 'str') return v.v.length > 0;
      if (v.t === 'void') return false;
    }
    return this.num(v, what) !== 0;
  }

  private uninitError(what: Expr): never {
    const name = this.text(what);
    this.fail({
      category: 'uninitialized',
      title: `\`${name}\` is used before it has a value`,
      line: what.loc.line,
      col: what.loc.col,
      endCol: what.loc.endCol,
      doing: this.py
        ? `The code reads \`${name}\` before any value was assigned to it in this function (Python: UnboundLocalError).`
        : `The code reads \`${name}\`, but nothing has been stored in it yet.${this.lang === 'cpp' || this.lang === 'c' ? ` In real ${this.langName} it would contain an unpredictable garbage value.` : ''}`,
      should: 'Every variable (and array element) must be given a value before it is read.',
      expected: `${name} should hold a starting value, e.g. 0 for a sum or counter.`,
      hint: this.py
        ? `Assign ${name} a starting value first (e.g. ${name} = 0). If it is a global variable you want to change inside a function, add "global ${name}" at the top of the function.`
        : what.kind === 'Index'
          ? 'Initialize the array when declaring it, e.g. int arr[5] = {0}; or fill it in a loop before reading.'
          : `Initialize it where it is declared, e.g. int ${name} = 0;`,
    });
  }

  private wrapInt(x: number, t: NumT, node: Expr): number {
    if (this.py) return t === 'double' ? x : Math.trunc(x);
    if (t === 'int') {
      if (x > INT_MAX || x < INT_MIN) {
        this.warnOnce(`ovf${node.loc.line}`, {
          category: 'runtime',
          title: 'Integer overflow',
          line: node.loc.line,
          doing: `\`${this.text(node)}\` produced ${x}, which does not fit in an int (range ${INT_MIN} … ${INT_MAX}). The value wraps around to a wrong number.`,
          should: 'Results must stay inside the range of the variable type.',
          hint: this.java ? 'Use long for large values (factorials, big sums, products).' : 'Use long long for large values (factorials, big sums, products).',
        });
        return x | 0;
      }
      return x;
    }
    if (t === 'll') return Math.trunc(x);
    return x;
  }

  // ------------------------------------------------------------ coercion & cloning
  private clone(v: Val): Val {
    if (this.refSem) return v;
    if (v.t === 'obj' && v.o.kind !== 'array') {
      return { t: 'obj', o: this.newObj(v.o.kind, v.o.elem, v.o.items.map((x) => this.clone(x))) };
    }
    if (v.t === 'obj' && v.o.kind === 'array') {
      // arrays nested in arrays (2D C arrays) are copied when copying the parent
      return v;
    }
    return v;
  }

  private defaultVal(t: TypeSpec, zero: boolean): Val {
    switch (t.name) {
      case 'int':
      case 'll':
      case 'double':
      case 'bool':
      case 'char':
        return zero ? { t: t.name as NumT, v: 0 } : { t: 'undef' };
      case 'string':
        return this.makeString('');
      case 'vector':
      case 'stack':
      case 'queue':
        return { t: 'obj', o: this.newObj(t.name as ObjKind, t.args![0]) };
      default:
        return zero ? { t: 'int', v: 0 } : { t: 'undef' };
    }
  }

  private coerce(v: Val, t: TypeSpec, node: Expr): Val {
    switch (t.name) {
      case 'int':
      case 'll':
      case 'double':
      case 'bool':
      case 'char': {
        if (v.t === 'undef') this.uninitError(node);
        const s = this.strOf(v);
        if (s !== null) {
          this.fail({
            category: 'compile',
            title: `Cannot store text in a ${typeToString(t)} variable`,
            line: node.loc.line,
            doing: `\`${this.text(node)}\` is a string, but the variable is a ${typeToString(t)}.`,
            hint: t.name === 'char' ? "A char holds one character in single quotes, like 'a'." : 'Use a string variable for text, or stoi(text) to convert text to a number.',
          });
        }
        let x = this.num(v, node);
        if (t.name === 'bool') return { t: 'bool', v: x !== 0 ? 1 : 0 };
        if (t.name === 'double') return { t: 'double', v: x };
        x = Math.trunc(x);
        if (t.name === 'char') return { t: 'char', v: ((x % 256) + 256) % 256 };
        return { t: t.name, v: this.wrapInt(x, t.name, node) };
      }
      case 'string': {
        if (v.t === 'char') return this.makeString(String.fromCharCode(v.v));
        const s = this.strOf(v);
        if (s === null) this.fail({ category: 'compile', title: `Cannot convert \`${this.text(node)}\` to a string`, line: node.loc.line, hint: 'Use to_string(number) to turn a number into text.' });
        return this.makeString(s);
      }
      case 'vector':
      case 'stack':
      case 'queue':
        if (v.t !== 'obj' || v.o.kind !== t.name) {
          this.fail({ category: 'compile', title: `Cannot convert \`${this.text(node)}\` to ${typeToString(t)}`, line: node.loc.line });
        }
        if (v.o.elem.name === 'dyn' && t.args?.[0]) v.o.elem = t.args[0];
        return this.clone(v);
      case 'auto':
        return v.t === 'str' ? this.makeString(v.v) : this.clone(v);
      case 'dyn':
        if (v.t === 'undef') this.uninitError(node);
        return v.t === 'str' ? this.makeString(v.v) : v;
      default:
        return v;
    }
  }

  // ------------------------------------------------------------ variables
  private lookup(name: string): Cell | undefined {
    const f = this.frame;
    if (f) {
      for (let i = f.scopes.length - 1; i >= 0; i--) {
        const c = f.scopes[i].get(name);
        if (c) return c;
      }
    }
    return this.globals.get(name);
  }

  private declare(cell: Cell) {
    if (this.frames.length === 0) this.globals.set(cell.name, cell);
    else {
      const sc = this.frame.scopes[this.frame.scopes.length - 1];
      sc.set(cell.name, cell);
    }
  }

  private read(box: Box): Val {
    return box.kind === 'var' ? box.val : box.o.items[box.i];
  }

  private objName(o: Obj): string {
    const search = (m: Map<string, Cell>): string | undefined => {
      for (const c of m.values()) {
        const v = this.read(c.box);
        if (v.t === 'obj' && v.o === o) return c.name;
      }
    };
    const f = this.frame;
    if (f) {
      for (let i = f.scopes.length - 1; i >= 0; i--) {
        const n = search(f.scopes[i]);
        if (n) return n;
      }
    }
    return search(this.globals) ?? 'the array';
  }

  // ------------------------------------------------------------ steps / snapshots
  private typeName(t: TypeSpec, v?: Val): string {
    if (this.py || t.name === 'dyn') {
      if (!v || v.t === 'undef') return this.py ? '—' : 'any';
      switch (v.t) {
        case 'int':
        case 'll':
          return 'int';
        case 'double':
          return 'float';
        case 'bool':
          return 'bool';
        case 'char':
          return 'str';
        case 'void':
          return 'None';
        case 'obj':
          return v.o.kind === 'string' ? 'str' : 'list';
        default:
          return v.t;
      }
    }
    if (this.java) {
      const m: Record<string, string> = { ll: 'long', bool: 'boolean', string: 'String', scanner: 'Scanner' };
      if (t.name === 'array') return `${this.typeName(t.args![0])}[]`;
      if (t.name === 'vector') return `ArrayList<${this.boxed(t.args![0])}>`;
      if (t.name === 'stack') return `Stack<${this.boxed(t.args![0])}>`;
      if (t.name === 'queue') return `Queue<${this.boxed(t.args![0])}>`;
      return m[t.name] ?? t.name;
    }
    if (this.lang === 'c' && t.name === 'array') return `${typeToString(t.args![0])}[]`;
    return typeToString(t);
  }
  private objLabel(o: Obj): string | undefined {
    if (this.py) return o.kind === 'string' ? 'str' : 'list';
    if (this.java) {
      if (o.kind === 'array') return `${this.typeName(o.elem)}[]`;
      if (o.kind === 'string') return 'String';
      return this.typeName(T(o.kind, [o.elem]));
    }
    return undefined;
  }
  private boxed(t: TypeSpec): string {
    return ({ int: 'Integer', ll: 'Long', double: 'Double', bool: 'Boolean', char: 'Character', string: 'String' } as Record<string, string>)[t.name] ?? this.typeName(t);
  }

  private serObj(o: Obj, objects: Record<number, SObject>) {
    if (objects[o.id]) return;
    if (!o.cache || o.cache.version !== o.version) {
      o.cache = {
        version: o.version,
        s: { id: o.id, kind: o.kind, elemType: this.py ? 'any' : this.typeName(o.elem), typeLabel: this.objLabel(o), items: o.items.map((x) => this.serVal(x, objects, o.elem)) },
      };
    } else {
      // nested objects still need to be registered
      for (const x of o.items) if (x.t === 'obj') this.serObj(x.o, objects);
    }
    objects[o.id] = o.cache.s;
  }

  private serVal(v: Val, objects: Record<number, SObject>, type?: TypeSpec): SValue {
    if (v.t === 'obj') {
      this.serObj(v.o, objects);
      return { k: 'ref', id: v.o.id };
    }
    if (v.t === 'undef') return { k: 'uninit', type: type ? typeToString(type) : '?' };
    if (isNum(v)) {
      const text = v.t === 'char' ? `'${charText(v.v)}'` : this.fmt(v);
      return { k: 'prim', type: v.t === 'll' ? 'long long' : v.t, text, num: v.v };
    }
    return { k: 'prim', type: v.t, text: this.fmt(v) };
  }

  private serScopes(scopes: Map<string, Cell>[], objects: Record<number, SObject>): SVar[] {
    const out = new Map<string, SVar>();
    for (const sc of scopes) {
      for (const c of sc.values()) {
        out.delete(c.name);
        if (c.name.startsWith('__')) continue;
        const v = this.read(c.box);
        out.set(c.name, { name: c.name, type: this.typeName(c.type, v), value: this.serVal(v, objects, c.type), isRef: (c.isRef && !this.refSem) || undefined });
      }
    }
    return [...out.values()];
  }

  private emit(kind: StepKind, loc: Loc | number, desc: string) {
    const line = typeof loc === 'number' ? loc : loc.line;
    if (!this.recording) {
      this.events = [];
      return;
    }
    if (this.steps.length >= LIMITS.maxSteps) {
      this.recording = false;
      this.truncated = true;
      this.events = [];
      return;
    }
    const objects: Record<number, SObject> = {};
    const frames: SFrame[] = this.frames.map((f) => ({ callId: f.callId, func: f.func, line: f.line, vars: this.serScopes(f.scopes, objects) }));
    // python: module-level variables ARE the globals and are shown in the <module> frame
    const globals = this.py ? [] : this.serScopes([this.globals], objects);
    // pointers: integer variables of the current frame that are used to index an object (or have pointer-ish names)
    const pointers: Step['pointers'] = {};
    const cur = frames[frames.length - 1];
    const candidates = [...(cur ? cur.vars : []), ...globals].filter((v) => v.value.k === 'prim' && (v.value.type === 'int' || v.value.type === 'long long'));
    for (const o of Object.values(objects)) {
      if (o.kind === 'stack' || o.kind === 'queue') continue;
      const used = this.indexVars.get(o.id);
      const list: { name: string; idx: number }[] = [];
      for (const v of candidates) {
        if (!(used?.has(v.name) || POINTER_NAMES.has(v.name))) continue;
        const idx = (v.value as { num: number }).num;
        if (idx >= -1 && idx <= o.items.length) list.push({ name: v.name, idx });
      }
      if (list.length) pointers[o.id] = list;
    }
    const f = this.frame;
    const loops: LoopInfo[] = f ? f.loops.map((l) => ({ line: l.node.loc.line, kind: l.kind, iter: l.iter, header: l.header })) : [];
    const loc2 = typeof loc === 'number' ? undefined : { line: loc.line, col: loc.col, endLine: loc.endLine, endCol: loc.endCol };
    const index = this.steps.length;
    for (const e of this.events) {
      if (e.type === 'write') (this.lastWrite[e.obj] ??= {})[e.idx] = index;
      if (e.type === 'swap') {
        (this.lastWrite[e.obj] ??= {})[e.i] = index;
        this.lastWrite[e.obj][e.j] = index;
      }
    }
    this.steps.push({
      index,
      line,
      loc: loc2,
      kind,
      desc,
      events: this.events,
      frames,
      globals,
      objects,
      pointers,
      outputLen: this.output.length,
      loops,
      callId: f ? f.callId : -1,
      counters: { ...this.counters },
    });
    this.events = [];
  }

  /** Record the final error step (always recorded, even past the step cap). */
  recordError(d: Diagnostic) {
    if (this.errorRecorded) return;
    this.errorRecorded = true;
    this.recording = true;
    const saved = LIMITS.maxSteps;
    LIMITS.maxSteps = Infinity;
    try {
      this.notes = [];
      this.emit('error', d.line ?? this.currentLine, `❌ ${d.title}`);
    } catch {
      /* snapshot failed: ignore */
    } finally {
      LIMITS.maxSteps = saved;
    }
    d.stepIndex = this.steps.length - 1;
    for (const c of this.calls) if (c.endStep === undefined) c.endStep = this.steps.length - 1;
  }

  /** the program is waiting for console input: record where it stopped */
  recordPause(target: string) {
    this.recording = true;
    const saved = LIMITS.maxSteps;
    LIMITS.maxSteps = Infinity;
    try {
      this.notes = [];
      this.emit('input', this.currentLine, `⌨️ Waiting for input → ${target}`);
    } catch {
      /* ignore */
    } finally {
      LIMITS.maxSteps = saved;
    }
    for (const c of this.calls) if (c.endStep === undefined) c.endStep = this.steps.length - 1;
  }

  private ev(e: TraceEvent) {
    if (this.recording) this.events.push(e);
  }

  private takeNotes(): string {
    const n = this.notes.join('; ');
    this.notes = [];
    return n;
  }

  // ------------------------------------------------------------ run
  run(): void {
    const main = this.funcs.get(this.py ? '<module>' : 'main');
    for (const g of this.prog.globals) this.execStmt(g);
    if (!main) return;
    this.currentLine = main.loc.line;
    this.callFunction(main, [], main.loc.line);
  }

  private callFunction(fn: FuncDecl, args: { val?: Val; box?: Box; text: string; node?: Expr }[], callLine: number): Val {
    if (this.frames.length >= LIMITS.maxDepth) this.recursionError(fn);
    const callId = this.nextCallId++;
    const parent = this.frames.length ? this.frame.callId : null;
    const argText = fn.params.map((p, i) => `${p.name} = ${args[i] ? this.argDisplay(args[i]) : '?'}`).join(', ');
    const node: CallNode = { id: callId, parent, func: fn.name, args: argText, startStep: this.steps.length, depth: this.frames.length };
    this.calls.push(node);
    this.counters.calls++;
    const isEntry = fn.name === 'main' || fn.name === '<module>';
    const frame: Frame = { func: fn.name, callId, scopes: [fn.name === '<module>' ? this.globals : new Map()], loops: [], line: fn.loc.line, fn, args: args.map((a) => this.argDisplay(a)) };
    // bind params
    const bound: Cell[] = [];
    fn.params.forEach((p, i) => {
      const a = args[i];
      let cell: Cell;
      if (p.type.ref && a.box) {
        cell = { name: p.name, type: p.type, box: a.box, isRef: true };
      } else if (p.isArray) {
        cell = { name: p.name, type: T('array', [p.type]), box: { kind: 'var', val: a.val! }, isRef: true };
      } else if (p.type.name === 'dyn') {
        // python parameter: the object reference / value is bound directly
        cell = { name: p.name, type: p.type, box: { kind: 'var', val: a.val ?? this.read(a.box!) }, isRef: false };
      } else {
        const v = a.val ?? this.read(a.box!);
        cell = { name: p.name, type: p.type, box: { kind: 'var', val: this.coerce(v, p.type, a.node ?? ({ kind: 'Ident', name: p.name, loc: p.loc } as Expr)) }, isRef: false };
      }
      bound.push(cell);
    });
    this.frames.push(frame);
    for (const c of bound) frame.scopes[0].set(c.name, c);
    const saveLine = this.currentLine;
    this.currentLine = fn.loc.line;
    this.ev({ type: 'call', callId, func: fn.name, args: argText });
    this.notes = [];
    this.emit('call', fn.loc.line, fn.name === '<module>' ? 'Program starts' : fn.name === 'main' ? 'Program starts: entering main()' : `Entering ${fn.name}(${argText})${callLine ? ` — called from line ${callLine}` : ''}`);
    let ret: Val = { t: 'void' };
    try {
      this.execBlock(fn.body, false);
      if (fn.ret.name !== 'void' && fn.ret.name !== 'dyn' && !isEntry) {
        this.fail({
          category: 'logic',
          title: `${fn.name}() ended without returning a value`,
          line: fn.body.loc.endLine,
          doing: `${fn.name}(${argText}) reached its closing '}' without hitting a return statement.`,
          should: `A function declared to return ${typeToString(fn.ret)} must return a value on every path.`,
          hint: 'Check every if/else branch: is there a path (e.g. when the condition is false) that has no return?',
        });
      }
      if (isEntry) ret = { t: 'int', v: 0 };
      else {
        this.notes = [];
        this.emit('return', fn.body.loc.endLine, `${fn.name}() finished and returns to the caller`);
      }
    } catch (e) {
      if (e instanceof ReturnSig) ret = e.val;
      else throw e;
    }
    if (isEntry) {
      this.notes = [];
      this.emit('end', fn.body.loc.endLine, fn.name === 'main' && !this.java ? `✅ Program finished (main returned ${isNum(ret) ? ret.v : 0}).` : '✅ Program finished.');
    }
    this.frames.pop();
    this.currentLine = saveLine;
    node.endStep = Math.max(node.startStep, this.steps.length - 1);
    node.ret = ret.t === 'void' ? undefined : this.fmt(ret);
    return ret;
  }

  private argDisplay(a: { val?: Val; box?: Box; text: string }): string {
    const v = a.val ?? (a.box ? this.read(a.box) : undefined);
    if (!v) return a.text;
    if (v.t === 'obj' && v.o.kind !== 'string') return a.text;
    return this.fmt(v);
  }

  private recursionError(fn: FuncDecl): never {
    const recent = this.frames.filter((f) => f.func === fn.name).slice(-6).map((f) => `${fn.name}(${f.args.join(', ')})`);
    const baseIf = this.findBaseCase(fn);
    this.fail({
      category: 'recursion',
      title: `Infinite recursion: ${fn.name}() keeps calling itself`,
      line: fn.loc.line,
      doing: `${fn.name}() has been called ${LIMITS.maxDepth} times in a row without any call returning. The most recent calls: ${recent.join(' → ')}. A real program would crash with a stack overflow.`,
      should: 'A recursive function needs a base case that returns without recursing, and every recursive call must get closer to that base case.',
      expected: baseIf ? `The base case \`${baseIf}\` should eventually become true.` : `Add a base case, e.g. if (n <= 1) return 1;`,
      hint: baseIf && baseIf.includes('==')
        ? `Your base case uses ==. If the argument can jump past that exact value (or start below it), it never matches. Consider <= instead, or check the argument passed in the recursive call.`
        : 'Check that the recursive call changes the argument (e.g. n - 1, not n) and that the base case is reachable.',
    });
  }

  private findBaseCase(fn: FuncDecl): string | undefined {
    for (const s of fn.body.body) {
      if (s.kind === 'If') {
        const hasReturn = (st: Stmt): boolean => st.kind === 'Return' || (st.kind === 'Block' && st.body.some(hasReturn));
        if (hasReturn(s.cons)) return this.text(s.test);
      }
    }
  }

  // ------------------------------------------------------------ statements
  private execBlock(b: Stmt & { kind: 'Block' }, newScope = true) {
    if (this.py) newScope = false;
    if (newScope) this.frame.scopes.push(new Map());
    try {
      for (const s of b.body) this.execStmt(s);
    } finally {
      if (newScope) this.frame.scopes.pop();
    }
  }

  private execStmt(s: Stmt): void {
    this.tick();
    this.currentLine = s.loc.line;
    if (this.frames.length) this.frame.line = s.loc.line;
    switch (s.kind) {
      case 'Block':
        return this.execBlock(s);
      case 'Empty':
        return;
      case 'Global':
        this.frame.globalNames ??= new Set();
        for (const n of s.names) this.frame.globalNames.add(n);
        return;
      case 'VarDecl':
        return this.execDecl(s);
      case 'ExprStmt': {
        this.notes = [];
        this.currentTarget = undefined;
        this.eval(s.expr);
        const n = this.takeNotes();
        const hasOut = this.events.some((e) => e.type === 'output');
        const hasIn = this.events.some((e) => e.type === 'input');
        this.emit(hasIn ? 'input' : hasOut ? 'output' : 'assign', s.loc, n || `Executed \`${this.text(s.expr)}\``);
        return;
      }
      case 'If': {
        this.notes = [];
        const c = this.truthy(this.eval(s.test), s.test);
        const pre = this.takeNotes();
        const summary = this.condSummary(s.test, c);
        this.emit('cond', s.test.loc, `${pre ? pre + '; ' : ''}if ${summary} — ${c ? 'so the if-block runs' : s.alt ? 'so the else-block runs' : 'so the if-block is skipped'}`);
        if (c) this.execStmt(s.cons);
        else if (s.alt) this.execStmt(s.alt);
        return;
      }
      case 'For':
        return this.execFor(s);
      case 'ForRange':
        return this.execForRange(s);
      case 'While':
      case 'DoWhile':
        return this.execWhile(s);
      case 'Return': {
        this.notes = [];
        let v: Val = { t: 'void' };
        if (s.value) {
          v = this.eval(s.value);
          const fn = this.frame.fn;
          if (fn && fn.ret.name !== 'void' && fn.ret.name !== 'auto') v = this.coerce(v, fn.ret, s.value);
          else if (v.t === 'str') v = this.makeString(v.v);
        }
        const pre = this.takeNotes();
        const f = this.frame;
        const fdesc = f.func === 'main' ? 'main returns — the program ends' : `${f.func}(${f.args.join(', ')}) returns ${v.t === 'void' ? '' : this.fmt(v)}`;
        if (f.func !== 'main') this.ev({ type: 'return', callId: f.callId, func: f.func, value: v.t === 'void' ? '' : this.fmt(v) });
        this.emit('return', s.loc, `${pre ? pre + '; ' : ''}${fdesc}`);
        throw new ReturnSig(v);
      }
      case 'Break':
        this.emit('jump', s.loc, 'break → leave the loop immediately');
        throw new BreakSig();
      case 'Continue':
        this.emit('jump', s.loc, 'continue → skip the rest of this iteration');
        throw new ContinueSig();
      case 'Switch': {
        const d = this.num(this.eval(s.disc), s.disc);
        let idx = s.cases.findIndex((c) => c.test && this.num(this.eval(c.test), c.test) === d);
        if (idx < 0) idx = s.cases.findIndex((c) => !c.test);
        this.emit('cond', s.disc.loc, `switch on \`${this.text(s.disc)}\` = ${d} → ${idx < 0 ? 'no case matches' : s.cases[idx].test ? `jump to case ${this.text(s.cases[idx].test!)}` : 'jump to default'}`);
        if (idx < 0) return;
        try {
          for (let k = idx; k < s.cases.length; k++) for (const st of s.cases[k].body) this.execStmt(st);
        } catch (e) {
          if (!(e instanceof BreakSig)) throw e;
        }
        return;
      }
    }
  }

  private condSummary(test: Expr, result: boolean): string {
    const cmps = this.events.filter((e): e is Extract<TraceEvent, { type: 'compare' }> => e.type === 'compare');
    const text = `\`${this.text(test)}\``;
    if (cmps.length === 0) return `${text} is ${result}`;
    const subs = cmps.map((c) => `${c.left} ${c.op} ${c.right} is ${c.result}`);
    return `${text} → ${subs.join(', ')}`;
  }

  private loopWatchVars(test: Expr | undefined): string[] {
    const names = new Set<string>();
    const walk = (e: Expr | undefined) => {
      if (!e) return;
      switch (e.kind) {
        case 'Ident':
          names.add(e.name);
          break;
        case 'Binary':
          walk(e.l);
          walk(e.r);
          break;
        case 'Unary':
          walk(e.arg);
          break;
        case 'Index':
          walk(e.obj);
          walk(e.index);
          break;
        case 'Method':
          walk(e.obj);
          e.args.forEach(walk);
          break;
        case 'Call':
          e.args.forEach(walk);
          break;
        case 'Cond':
          walk(e.test);
          walk(e.cons);
          walk(e.alt);
          break;
        default:
      }
    };
    walk(test);
    return [...names].filter((n) => {
      const c = this.lookup(n);
      return c && isNum(this.read(c.box));
    });
  }

  private pushLoop(node: Stmt, kind: LoopInfo['kind'], header: string, test?: Expr): LoopCtx {
    const ctx: LoopCtx = { node, kind, iter: 0, header, watch: [], history: {}, first: {} };
    this.frame.loops.push(ctx);
    ctx.watch = this.loopWatchVars(test);
    return ctx;
  }

  private loopIter(ctx: LoopCtx, test?: Expr, update?: Expr) {
    ctx.iter++;
    if (ctx.watch.length) {
      for (const n of ctx.watch) {
        const c = this.lookup(n);
        const v = c ? this.fmt(this.read(c.box)) : '?';
        if (ctx.iter <= 1) ctx.first[n] = v;
        const h = (ctx.history[n] ??= []);
        h.push(v);
        if (h.length > 5) h.shift();
      }
    }
    if (ctx.iter > LIMITS.maxLoopIter) this.infiniteLoop(ctx, test, update);
  }

  private infiniteLoop(ctx: LoopCtx, test?: Expr, update?: Expr): never {
    const testText = test ? this.text(test) : 'true';
    const stuck: string[] = [];
    const moving: string[] = [];
    for (const n of ctx.watch) {
      const h = ctx.history[n] ?? [];
      if (h.length && h.every((x) => x === h[0])) stuck.push(`${n} = ${h[0]}`);
      else moving.push(`${n}: started at ${ctx.first[n]}, recently ${h.join(', ')}`);
    }
    let hint: string;
    let doing = `The loop on line ${ctx.node.loc.line} has already run ${LIMITS.maxLoopIter.toLocaleString()} times and its condition \`${testText}\` is still true, so it would never stop.`;
    const updTargets = update ? this.assignedNames(update) : [];
    const watchSet = new Set(ctx.watch);
    if (!test) {
      hint = 'This loop has no condition. Add a condition or a break statement that eventually runs.';
    } else if (update && updTargets.length && !updTargets.some((n) => watchSet.has(n))) {
      hint = `The update part \`${this.text(update)}\` changes ${updTargets.join(', ')}, but the condition \`${testText}\` checks ${ctx.watch.join(', ')}. Make the update change the variable the condition depends on.`;
    } else if (stuck.length && !moving.length) {
      hint = `In the latest iterations, ${stuck.join(' and ')} never changed, so the condition gives the same answer forever. Make sure the loop body updates ${stuck.map((s) => s.split(' ')[0]).join('/')} on every path (for example low = mid + 1 instead of low = mid).`;
    } else if (moving.length) {
      doing += ` Values are changing, but in the wrong direction: ${moving.join('; ')}.`;
      hint = 'The loop variable moves away from the value that would make the condition false. Check whether you should increment (++) instead of decrement (--), or flip the comparison.';
    } else {
      hint = 'Check that something inside the loop eventually makes the condition false.';
    }
    this.fail({
      category: 'infinite-loop',
      title: `Infinite loop detected on line ${ctx.node.loc.line}`,
      line: ctx.node.loc.line,
      doing,
      should: 'Each iteration must make progress toward making the loop condition false.',
      expected: stuck.length ? `Values stuck at: ${stuck.join(', ')}` : moving.length ? moving.join('; ') : undefined,
      hint,
    });
  }

  private assignedNames(e: Expr): string[] {
    if (e.kind === 'Update' && e.arg.kind === 'Ident') return [e.arg.name];
    if (e.kind === 'Assign' && e.target.kind === 'Ident') return [e.target.name];
    return [];
  }

  private execFor(s: Stmt & { kind: 'For' }) {
    if (!this.py) this.frame.scopes.push(new Map());
    const header = this.prog.src.slice(s.loc.start, s.headerEnd).replace(/\s+/g, ' ');
    try {
      if (s.init) this.execStmt(s.init);
      const ctx = this.pushLoop(s, 'for', header, s.test);
      try {
        let pre = '';
        for (;;) {
          this.tick();
          this.currentLine = s.loc.line;
          let c = true;
          if (s.test) {
            this.notes = [];
            c = this.truthy(this.eval(s.test), s.test);
            this.notes = [];
          }
          const sum = s.test ? this.condSummary(s.test, c) : '(no condition)';
          this.emit('loop', s.test ? s.test.loc : s.loc, `${pre}${ctx.iter === 0 ? 'for loop starts: ' : ''}check ${sum} — ${c ? `run iteration ${ctx.iter + 1}` : 'so the loop ends'}`);
          if (!c) break;
          this.loopIter(ctx, s.test, s.update);
          try {
            this.execStmt(s.body);
          } catch (e) {
            if (e instanceof BreakSig) break;
            if (!(e instanceof ContinueSig)) throw e;
          }
          pre = '';
          if (s.update) {
            this.currentLine = s.loc.line;
            this.notes = [];
            this.eval(s.update);
            pre = `${this.takeNotes() || this.text(s.update)}, then `;
          }
        }
      } finally {
        this.frame.loops.pop();
      }
    } finally {
      if (!this.py) this.frame.scopes.pop();
    }
  }

  private execWhile(s: Stmt & ({ kind: 'While' } | { kind: 'DoWhile' })) {
    const isDo = s.kind === 'DoWhile';
    const header = isDo ? `do … while (${this.text(s.test)})` : this.prog.src.slice(s.loc.start, s.headerEnd).replace(/\s+/g, ' ');
    const ctx = this.pushLoop(s, isDo ? 'do-while' : 'while', header, s.test);
    try {
      let first = true;
      for (;;) {
        this.tick();
        if (!(isDo && first)) {
          this.currentLine = s.test.loc.line;
          this.notes = [];
          const c = this.truthy(this.eval(s.test), s.test);
          const pre = this.takeNotes();
          this.emit('loop', s.test.loc, `${pre ? pre + '; ' : ''}${isDo ? 'do-while' : 'while'} check ${this.condSummary(s.test, c)} — ${c ? `run iteration ${ctx.iter + 1}` : 'so the loop ends'}`);
          if (!c) break;
        }
        first = false;
        this.loopIter(ctx, s.test);
        try {
          this.execStmt(s.body);
        } catch (e) {
          if (e instanceof BreakSig) break;
          if (!(e instanceof ContinueSig)) throw e;
        }
      }
    } finally {
      this.frame.loops.pop();
    }
  }

  private execForRange(s: Stmt & { kind: 'ForRange' }) {
    const coll = this.eval(s.iter);
    if (coll.t !== 'obj') this.fail({ category: 'compile', title: `Cannot loop over \`${this.text(s.iter)}\``, hint: 'A range-for needs an array, vector or string: for (int x : arr)' });
    const o = coll.o;
    const header = this.prog.src.slice(s.loc.start, s.headerEnd).replace(/\s+/g, ' ');
    const ctx = this.pushLoop(s, 'range-for', header);
    if (!this.py) this.frame.scopes.push(new Map());
    try {
      for (let i = 0; i < o.items.length; i++) {
        this.tick();
        this.loopIter(ctx);
        const scope = this.frame.scopes[this.frame.scopes.length - 1];
        const t: TypeSpec = s.varType.name === 'auto' ? { ...o.elem, ref: s.varType.ref } : s.varType;
        const cell: Cell = s.varType.ref
          ? { name: s.name, type: t, box: { kind: 'elem', o, i }, isRef: true }
          : { name: s.name, type: t, box: { kind: 'var', val: this.py && o.kind === 'string' ? this.makeString(String.fromCharCode((o.items[i] as { v: number }).v)) : this.coerce(o.items[i], t, s.iter) }, isRef: false };
        scope.set(s.name, cell);
        this.ev({ type: 'read', obj: o.id, idx: i });
        this.recordIndexVarName(o, '__range');
        this.emit('loop', s.loc, `range-for: ${s.name} = ${this.fmt(o.items[i])} (element ${i} of ${this.text(s.iter)}) → iteration ${i + 1}`);
        try {
          this.execStmt(s.body);
        } catch (e) {
          if (e instanceof BreakSig) break;
          if (!(e instanceof ContinueSig)) throw e;
        }
      }
      this.emit('loop', s.loc, `range-for over ${this.text(s.iter)} finished`);
    } finally {
      if (!this.py) this.frame.scopes.pop();
      this.frame.loops.pop();
    }
  }

  private execDecl(s: Stmt & { kind: 'VarDecl' }) {
    const isGlobal = this.frames.length === 0;
    const descs: string[] = [];
    this.notes = [];
    for (const d of s.decls) {
      this.currentTarget = d.name;
      let type = s.type;
      let val: Val;
      if (d.dims.length) {
        // C-style array
        const dims = d.dims.map((e) => (e ? this.num(this.eval(e), e) : null));
        let init = d.init;
        if (init && init.kind === 'Str' && type.name === 'char') {
          init = { kind: 'InitList', items: [...init.value, '\0'].map((ch) => ({ kind: 'Char', value: ch, loc: init!.loc }) as Expr), loc: init.loc };
        }
        if (dims[0] === null) {
          if (!init || init.kind !== 'InitList') {
            this.fail({ category: 'compile', title: `Array ${d.name}[] needs a size or an initializer list`, line: d.loc.line, hint: `Write int ${d.name}[5]; or int ${d.name}[] = {1, 2, 3};` });
          }
          dims[0] = init.items.length;
        }
        for (const n of dims) {
          if (n! < 0) this.fail({ category: 'runtime', title: `Array size cannot be negative (${n})`, line: d.loc.line });
          if (n! > 1_000_000) this.fail({ category: 'runtime', title: `Array of ${n} elements is too large for the visualizer`, line: d.loc.line, hint: 'Use a small input (under a few hundred elements) so each step can be shown.' });
        }
        val = this.makeCArray(type, dims as number[], init, isGlobal || !!init, d.loc);
        type = T('array', [s.type]);
        const v = val as { o: Obj };
        descs.push(`Created array ${d.name}[${dims.join('][')}]${init || isGlobal ? ` = ${this.fmt(val)}` : ' (elements not initialized yet)'}`);
        this.ev({ type: 'container', obj: v.o.id, op: 'create' });
      } else if (d.ctorArgs) {
        val = this.construct(type, d.ctorArgs, d.loc);
        descs.push(`Created ${this.typeName(type)} ${d.name} = ${this.fmt(val)}`);
      } else if (d.init) {
        if (d.init.kind === 'InitList' && type.name === 'array') {
          let elem = type.args![0];
          while (elem.name === 'array') elem = elem.args![0];
          val = this.arrayFromInit(elem, d.init);
        } else if (d.init.kind === 'InitList') {
          val = this.fromInitList(type, d.init);
        } else {
          const raw = this.eval(d.init);
          if (type.name === 'auto') {
            type = this.typeOf(raw);
          }
          val = this.coerce(raw, type, d.init);
        }
        const pre = this.takeNotes();
        descs.push(`${pre ? pre + '; ' : ''}${s.type.ref ? 'Reference' : 'Created'} ${this.typeName(type, val)} ${d.name} = ${this.fmt(val)}`);
      } else {
        if (type.name === 'auto') this.fail({ category: 'compile', title: `auto variable ${d.name} needs an initial value`, line: d.loc.line });
        val = this.defaultVal(type, isGlobal);
        descs.push(val.t === 'undef' ? `Declared ${this.typeName(type)} ${d.name} (no value yet)` : `Created ${this.typeName(type)} ${d.name} = ${this.fmt(val)}`);
      }
      if (s.type.ref && d.init) {
        const lv = this.lvalue(d.init);
        this.declare({ name: d.name, type, box: lv.box, isRef: true });
      } else {
        this.declare({ name: d.name, type, box: { kind: 'var', val }, isRef: false });
      }
    }
    this.notes = [];
    this.emit('decl', s.loc, descs.join('; '));
  }

  private typeOf(v: Val): TypeSpec {
    if (isNum(v)) return T(v.t);
    if (v.t === 'str') return T('string');
    if (v.t === 'obj') return v.o.kind === 'string' ? T('string') : T(v.o.kind, [v.o.elem]);
    return T('auto');
  }

  private makeCArray(elem: TypeSpec, dims: number[], init: Expr | undefined, zero: boolean, loc: Loc): Val {
    const [n, ...rest] = dims;
    const items: Val[] = [];
    const list = init && init.kind === 'InitList' ? init.items : [];
    if (list.length > n) {
      this.fail({
        category: 'compile',
        title: `Too many values in the initializer: ${list.length} values for an array of size ${n}`,
        line: loc.line,
        hint: `Either increase the size to ${list.length} or leave the size empty: ${elem.name} arr[] = {...};`,
      });
    }
    for (let i = 0; i < n; i++) {
      if (rest.length) items.push(this.makeCArray(elem, rest, list[i], zero || !!init, loc));
      else if (i < list.length) items.push(this.coerce(this.eval(list[i]), elem, list[i]));
      else items.push(this.defaultVal(elem, zero || !!init));
    }
    return { t: 'obj', o: this.newObj('array', rest.length ? T('array', [elem]) : elem, items) };
  }

  private fromInitList(type: TypeSpec, init: Expr & { kind: 'InitList' }): Val {
    if (type.name === 'vector') {
      const et = type.args![0];
      const items = init.items.map((it) => (it.kind === 'InitList' ? this.fromInitList(et, it) : this.coerce(this.eval(it), et, it)));
      return { t: 'obj', o: this.newObj('vector', et, items) };
    }
    if (init.items.length === 0) return this.defaultVal(type, true);
    if (init.items.length === 1) return this.coerce(this.eval(init.items[0]), type, init.items[0]);
    this.fail({ category: 'compile', title: `A ${typeToString(type)} cannot be initialized from a list of ${init.items.length} values`, line: init.loc.line });
  }

  private arrayFromInit(elem: TypeSpec, init: Expr & { kind: 'InitList' }): Val {
    const items = init.items.map((it) => (it.kind === 'InitList' ? this.arrayFromInit(elem, it) : this.coerce(this.eval(it), elem, it)));
    const nested = init.items.some((it) => it.kind === 'InitList');
    return { t: 'obj', o: this.newObj('array', nested ? T('array', [elem]) : elem, items) };
  }

  private construct(type: TypeSpec, args: Expr[], loc: Loc): Val {
    if (type.name === 'scanner') return { t: 'stream', s: 'cin' };
    if (type.name === 'array') {
      // Java: new int[n], new int[n][m], new int[]{1, 2, 3}
      let elem = type.args![0];
      while (elem.name === 'array') elem = elem.args![0];
      if (args[0]?.kind === 'InitList') return this.arrayFromInit(elem, args[0]);
      const dims = args.map((a) => this.num(this.eval(a), a));
      for (const n of dims) {
        if (n < 0) this.fail({ category: 'runtime', title: `NegativeArraySizeException: ${n}`, line: loc.line });
        if (n > 1_000_000) this.fail({ category: 'runtime', title: `Array of ${n} elements is too large for the visualizer`, line: loc.line });
      }
      return this.makeCArray(elem, dims, undefined, true, loc);
    }
    if (type.name === 'vector') {
      const et = type.args![0];
      if (args.length === 0) return { t: 'obj', o: this.newObj('vector', et) };
      const n = this.num(this.eval(args[0]), args[0]);
      if (n < 0 || n > 1_000_000) this.fail({ category: 'runtime', title: `Invalid vector size ${n}`, line: loc.line });
      const fill = args[1] ? this.coerce(this.eval(args[1]), et, args[1]) : this.defaultVal(et, true);
      const items: Val[] = [];
      for (let i = 0; i < n; i++) items.push(this.clone(fill));
      return { t: 'obj', o: this.newObj('vector', et, items) };
    }
    if (type.name === 'string') {
      if (args.length === 2) {
        const n = this.num(this.eval(args[0]), args[0]);
        const c = this.num(this.eval(args[1]), args[1]);
        return this.makeString(String.fromCharCode(c).repeat(Math.max(0, n)));
      }
      if (args.length === 1) return this.coerce(this.eval(args[0]), type, args[0]);
      return this.makeString('');
    }
    if (type.name === 'stack' || type.name === 'queue') return this.defaultVal(type, true);
    if (args.length === 1) return this.coerce(this.eval(args[0]), type, args[0]);
    return this.defaultVal(type, true);
  }

  // ------------------------------------------------------------ lvalues
  private lvalue(e: Expr, forAssign = false): { box: Box; type: TypeSpec; text: string } {
    if (e.kind === 'Ident' && this.py && forAssign) {
      // Python: assignment creates a local variable unless it already exists here (or is declared global)
      const f = this.frame;
      const isGlobal = f.func === '<module>' || f.globalNames?.has(e.name);
      const scope = isGlobal ? this.globals : f.scopes[f.scopes.length - 1];
      let c = scope.get(e.name);
      if (!c) {
        c = { name: e.name, type: T('dyn'), box: { kind: 'var', val: { t: 'undef' } }, isRef: false };
        scope.set(e.name, c);
      }
      return { box: c.box, type: c.type, text: e.name };
    }
    if (e.kind === 'Ident') {
      const c = this.lookup(e.name);
      if (!c) this.undeclared(e);
      return { box: c.box, type: c.type.name === 'array' ? c.type : { ...c.type, ref: false }, text: e.name };
    }
    if (e.kind === 'Index') {
      const { o, i } = this.indexTarget(e, true);
      return { box: { kind: 'elem', o, i }, type: o.elem, text: `${this.text(e.obj)}[${i}]` };
    }
    this.fail({ category: 'compile', title: `\`${this.text(e)}\` cannot be assigned to or passed by reference`, line: e.loc.line, hint: 'Only variables and array elements can be changed.' });
  }

  private undeclared(e: Expr & { kind: 'Ident' }): never {
    const names = new Set<string>([...this.globals.keys(), ...this.funcs.keys()]);
    this.frame?.scopes.forEach((sc) => sc.forEach((_, k) => names.add(k)));
    let best: string | undefined;
    let bd = 3;
    for (const n of names) {
      const d = editDistance(n.toLowerCase(), e.name.toLowerCase());
      if (d < bd && d <= Math.max(1, Math.floor(e.name.length / 3))) [best, bd] = [n, d];
    }
    this.fail({
      category: 'compile',
      title: this.py ? `NameError: name '${e.name}' is not defined` : `'${e.name}' was not declared`,
      line: e.loc.line,
      col: e.loc.col,
      endCol: e.loc.endCol,
      doing: `The code uses '${e.name}', but no variable or function with that name exists at this point.`,
      hint: best ? `Did you mean '${best}'? (names are case-sensitive)` : this.py ? `Assign it first, e.g. ${e.name} = 0` : `Declare it before use, e.g. int ${e.name} = 0;`,
    });
  }

  private write(box: Box, v: Val, type: TypeSpec, node: Expr, targetText: string): { old: Val; neu: Val } {
    const neu = type.name === 'array' ? v : this.coerce(v, type, node);
    if (box.kind === 'var') {
      const old = box.val;
      box.val = neu;
      return { old, neu };
    }
    const old = box.o.items[box.i];
    box.o.items[box.i] = neu;
    box.o.version++;
    this.counters.writes++;
    this.ev({ type: 'write', obj: box.o.id, idx: box.i, old: this.fmt(old), val: this.fmt(neu) });
    // detect a manual swap (temp = a[i]; a[i] = a[j]; a[j] = temp;)
    const lw = this.lastElemWrite;
    if (lw && lw.o === box.o && lw.i !== box.i && this.ops - lw.op < 14 && isNum(old) && isNum(neu) && isNum(lw.old) && isNum(lw.neu) && old.v === lw.neu.v && neu.v === lw.old.v) {
      this.counters.swaps++;
      this.ev({ type: 'swap', obj: box.o.id, i: lw.i, j: box.i, auto: true });
      this.notes.push(`(that completes a swap of positions ${lw.i} and ${box.i})`);
      this.lastElemWrite = undefined;
    } else {
      this.lastElemWrite = { o: box.o, i: box.i, old, neu, op: this.ops };
    }
    void targetText;
    return { old, neu };
  }

  private recordIndexVar(o: Obj, idx: Expr) {
    let name: string | undefined;
    if (idx.kind === 'Ident') name = idx.name;
    else if (idx.kind === 'Binary' && (idx.op === '+' || idx.op === '-') && idx.l.kind === 'Ident' && idx.r.kind === 'Num') name = idx.l.name;
    if (name) this.recordIndexVarName(o, name);
  }
  private recordIndexVarName(o: Obj, name: string) {
    let s = this.indexVars.get(o.id);
    if (!s) this.indexVars.set(o.id, (s = new Set()));
    s.add(name);
  }

  private indexTarget(e: Expr & { kind: 'Index' }, forWrite: boolean): { o: Obj; i: number } {
    const base = this.eval(e.obj);
    if (base.t === 'str') {
      return { o: (this.makeString(base.v) as { o: Obj }).o, i: this.num(this.eval(e.index), e.index) };
    }
    if (base.t !== 'obj' || base.o.kind === 'stack' || base.o.kind === 'queue') {
      if (base.t === 'undef') this.uninitError(e.obj);
      this.fail({
        category: 'compile',
        title: `\`${this.text(e.obj)}\` cannot be indexed with [ ]`,
        line: e.loc.line,
        doing: `\`${this.text(e.obj)}\` is ${base.t === 'obj' ? `a ${base.o.kind}` : `a single ${base.t} value`}, not an array.`,
        hint: base.t === 'obj' ? `A ${base.o.kind} only allows access at one end (top()/front()).` : 'Only arrays, vectors and strings support [index].',
      });
    }
    const o = base.o;
    const iv = this.eval(e.index);
    if (iv.t === 'double') {
      this.fail({ category: 'compile', title: `Array index \`${this.text(e.index)}\` must be an integer, not a double`, line: e.loc.line, hint: 'Use an int variable as the index, or convert with (int).' });
    }
    let i = this.num(iv, e.index);
    this.recordIndexVar(o, e.index);
    const n = o.items.length;
    if (this.py && i < 0 && i >= -n) i += n; // python negative indexing: a[-1] is the last element
    if (forWrite && this.refSem && o.kind === 'string') {
      this.fail({
        category: 'compile',
        title: 'Strings cannot be changed in place',
        line: e.loc.line,
        doing: `\`${this.text(e)} = ...\` tries to modify one character, but ${this.langName} strings are immutable.`,
        hint: this.py ? 'Convert to a list first: chars = list(s), change chars[i], then s = "".join(chars).' : 'Use a char[] (s.toCharArray()) or a StringBuilder.',
      });
    }
    if (i < 0 || i >= n) {
      if (!forWrite && o.kind === 'string' && i === n) return { o, i: -1 };
      this.oobError(e, o, i, forWrite);
    }
    return { o, i };
  }

  private oobError(e: Expr & { kind: 'Index' }, o: Obj, i: number, forWrite: boolean): never {
    const name = this.text(e.obj);
    const n = o.items.length;
    const idxText = this.text(e.index);
    // variable values involved in the index expression
    const vars = this.loopWatchVars(e.index).map((v) => `${v} = ${this.fmt(this.read(this.lookup(v)!.box))}`);
    const valuesText = vars.length ? `${vars.join(', ')}, so ${idxText} = ${i}` : `${idxText} = ${i}`;
    // find the loop responsible
    let hint = `Check how \`${idxText}\` is computed before this line.`;
    const idents = new Set(this.loopWatchVars(e.index));
    const loops = [...this.frame.loops].reverse();
    const loop = loops.find((l) => {
      const test = l.node.kind === 'For' ? l.node.test : l.node.kind === 'While' || l.node.kind === 'DoWhile' ? l.node.test : undefined;
      return test && this.loopWatchVars(test).some((x) => idents.has(x));
    });
    let expected = n > 0 ? `${name} has ${n} element${n === 1 ? '' : 's'}: valid indices are 0 … ${n - 1}.` : `${name} is empty, so no index is valid.`;
    if (loop) {
      const test = (loop.node as { test?: Expr }).test!;
      const tt = this.text(test);
      if (test.kind === 'Binary' && test.op === '<=') {
        hint = `The loop condition \`${tt}\` (line ${loop.node.loc.line}) lets ${this.text(test.l)} become equal to ${this.text(test.r)}, which is one past the last valid index. Think about whether < should be used instead of <=.`;
      } else if (e.index.kind === 'Binary' && e.index.op === '+' && e.index.r.kind === 'Num' && test.kind === 'Binary' && test.op === '<') {
        const k = e.index.r.value;
        hint = `You access \`${idxText}\`, which is ${k} ahead of ${this.text(e.index.l)}. So the loop on line ${loop.node.loc.line} must stop ${k} position${k > 1 ? 's' : ''} earlier than \`${tt}\` allows. Adjust the right side of the condition so that ${idxText} never reaches ${n}.`;
        expected += ` The last valid value is ${this.text(e.index.l)} = ${n - 1 - k}.`;
      } else if (i < 0) {
        hint = `The index went negative. Check where ${[...idents].join('/')} is decreased and whether the loop condition \`${tt}\` stops it at 0.`;
      } else {
        hint = `Look at the loop condition \`${tt}\` on line ${loop.node.loc.line}: it allows ${idxText} to reach ${i}.`;
      }
    } else if (i < 0) {
      hint = 'The index is negative. Array indices start at 0.';
      if (e.index.kind === 'Binary' && e.index.op === '-') hint = `\`${idxText}\` is negative here — when ${this.text(e.index.l)} is 0, subtracting gives -1. Start from a larger value or check before accessing.`;
    }
    this.fail({
      category: 'out-of-bounds',
      title: this.py ? `IndexError: ${name}[${i}] is out of range` : `Array index out of bounds: ${name}[${i}]`,
      line: e.loc.line,
      col: e.loc.col,
      endCol: e.loc.endCol,
      doing: `\`${this.text(e)}\` tries to ${forWrite ? 'write to' : 'read'} index ${i} (${valuesText}), but ${name} only has ${n} element${n === 1 ? '' : 's'}. ${
        this.py ? 'Python raises IndexError: list index out of range.' : this.java ? 'Java throws ArrayIndexOutOfBoundsException.' : `In real ${this.langName} this reads/overwrites random memory or crashes.`
      }`,
      should: `Every index must be between 0 and ${Math.max(0, n - 1)} (size - 1).`,
      expected,
      hint,
    });
  }

  // ------------------------------------------------------------ expressions
  private evalOperand(e: Expr): { v: Val; cell?: { obj: number; idx: number } } {
    if (e.kind === 'Method' && (e.name === 'get' || e.name === 'charAt')) this.lastIndexed = undefined;
    if (e.kind === 'Index' || (e.kind === 'Method' && (e.name === 'get' || e.name === 'charAt'))) {
      const v = this.eval(e);
      const base = this.lastIndexed;
      return { v, cell: base ? { obj: base.o.id, idx: base.i } : undefined };
    }
    return { v: this.eval(e) };
  }
  private lastIndexed?: { o: Obj; i: number };

  eval(e: Expr): Val {
    this.tick();
    switch (e.kind) {
      case 'Num':
        return e.isFloat ? { t: 'double', v: e.value } : { t: Math.abs(e.value) > INT_MAX ? 'll' : 'int', v: e.value };
      case 'Char':
        return { t: 'char', v: e.value.charCodeAt(0) || 0 };
      case 'Str':
        return { t: 'str', v: e.value };
      case 'Bool':
        return { t: 'bool', v: e.value ? 1 : 0 };
      case 'Comparator':
        return { t: 'cmp', name: e.name };
      case 'Ident':
        return this.evalIdent(e);
      case 'Index': {
        const { o, i } = this.indexTarget(e, false);
        if (i === -1) return { t: 'char', v: 0 };
        this.ev({ type: 'read', obj: o.id, idx: i });
        this.lastIndexed = { o, i };
        const v = o.items[i];
        if (v.t === 'undef') this.uninitError(e);
        if (this.py && o.kind === 'string' && v.t === 'char') return this.makeString(String.fromCharCode(v.v));
        return v;
      }
      case 'Binary':
        return this.evalBinary(e);
      case 'Assign':
        return this.evalAssign(e);
      case 'Unary': {
        if (e.op === '&') {
          this.fail({ category: 'unsupported', title: 'Taking an address with & is only supported inside scanf(...)', line: e.loc.line, hint: 'Pointers are not supported by the visualizer yet. Use arrays and indexes instead.' });
        }
        const v = this.eval(e.arg);
        if (e.op === '!') return { t: 'bool', v: this.truthy(v, e.arg) ? 0 : 1 };
        const x = this.num(v, e.arg);
        const t: NumT = v.t === 'double' ? 'double' : v.t === 'll' ? 'll' : 'int';
        if (e.op === '-') return { t, v: this.wrapInt(-x, t, e) };
        if (e.op === '~') return { t, v: ~x };
        return { t, v: x };
      }
      case 'Update': {
        const lv = this.lvalue(e.arg);
        const old = this.read(lv.box);
        if (old.t === 'undef') this.uninitError(e.arg);
        const x = this.num(old, e.arg);
        const nv: Val = { t: (old as { t: NumT }).t, v: e.op === '++' ? x + 1 : x - 1 };
        const { neu } = this.write(lv.box, nv, lv.type, e, lv.text);
        this.notes.push(`${this.text(e)} → ${this.text(e.arg)} is now ${this.fmt(neu)}`);
        return e.prefix ? neu : old;
      }
      case 'Cond': {
        const c = this.truthy(this.eval(e.test), e.test);
        return c ? this.eval(e.cons) : this.eval(e.alt);
      }
      case 'Call':
        return this.evalCall(e);
      case 'Method':
        return this.evalMethod(e);
      case 'Cast': {
        const v = this.eval(e.arg);
        return this.coerce(v, e.type, e.arg);
      }
      case 'Construct':
        return this.construct(e.type, e.args, e.loc);
      case 'Sizeof': {
        if (e.type) return { t: 'int', v: this.sizeOfType(e.type) };
        const v = this.eval(e.arg!);
        return { t: 'int', v: this.sizeOfVal(v) };
      }
      case 'InitList': {
        // used e.g. in max({a, b, c}) or v = {1,2,3}
        const items = e.items.map((x) => this.eval(x));
        if (this.py) return { t: 'obj', o: this.newObj('vector', T('dyn'), items.map((v) => (v.t === 'str' ? this.makeString(v.v) : v))) };
        return { t: 'obj', o: this.newObj('vector', items[0] ? this.typeOf(items[0]) : INT, items) };
      }
      case 'TupleAssign':
        return this.evalTupleAssign(e);
      case 'ListComp':
        return this.evalListComp(e);
    }
  }

  private sizeOfType(t: TypeSpec): number {
    switch (t.name) {
      case 'char':
      case 'bool':
        return 1;
      case 'll':
      case 'double':
        return 8;
      case 'int':
        return 4;
      default:
        return 24;
    }
  }
  private sizeOfVal(v: Val): number {
    if (v.t === 'obj') {
      if (v.o.kind === 'array') return v.o.items.length * (v.o.items[0] ? this.sizeOfVal(v.o.items[0]) : this.sizeOfType(v.o.elem));
      return v.o.kind === 'string' ? 32 : 24;
    }
    if (v.t === 'undef') return 4;
    return isNum(v) ? this.sizeOfType(T(v.t)) : 8;
  }

  private evalIdent(e: Expr & { kind: 'Ident' }): Val {
    switch (e.name) {
      case 'cout':
      case 'cerr':
        return { t: 'stream', s: 'cout' };
      case 'cin':
        return { t: 'stream', s: 'cin' };
      case 'endl':
        return { t: 'manip', m: 'endl' };
      case 'fixed':
        return { t: 'manip', m: 'fixed' };
    }
    const c = this.lookup(e.name);
    if (!c) {
      switch (e.name) {
        case 'INT_MAX':
          return { t: 'int', v: INT_MAX };
        case 'INT_MIN':
          return { t: 'int', v: INT_MIN };
        case 'LLONG_MAX':
          return { t: 'll', v: Number.MAX_SAFE_INTEGER };
        case 'LLONG_MIN':
          return { t: 'll', v: Number.MIN_SAFE_INTEGER };
        case 'Integer.MAX_VALUE':
          return { t: 'int', v: INT_MAX };
        case 'Integer.MIN_VALUE':
          return { t: 'int', v: INT_MIN };
        case 'Long.MAX_VALUE':
          return { t: 'll', v: Number.MAX_SAFE_INTEGER };
        case 'Long.MIN_VALUE':
          return { t: 'll', v: Number.MIN_SAFE_INTEGER };
        case 'None':
          if (this.py) return { t: 'void' };
          break;
        case 'float(\'inf\')':
          return { t: 'double', v: Infinity };
      }
      this.undeclared(e);
    }
    const v = this.read(c.box);
    if (v.t === 'undef') this.uninitError(e);
    return v;
  }

  private static ARITH: Record<string, (a: number, b: number) => number> = {
    '+': (a, b) => a + b,
    '-': (a, b) => a - b,
    '*': (a, b) => a * b,
    '&': (a, b) => a & b,
    '|': (a, b) => a | b,
    '^': (a, b) => a ^ b,
    '<<': (a, b) => a * 2 ** b,
    '>>': (a, b) => Math.floor(a / 2 ** b),
  };

  private promote(a: Val, b: Val): NumT {
    if (a.t === 'double' || b.t === 'double') return 'double';
    if (a.t === 'll' || b.t === 'll') return 'll';
    return 'int';
  }

  private evalBinary(e: Expr & { kind: 'Binary' }): Val {
    const op = e.op;
    if (op === '&&' || op === '||') {
      const l = this.truthy(this.eval(e.l), e.l);
      if (op === '&&' && !l) return { t: 'bool', v: 0 };
      if (op === '||' && l) return { t: 'bool', v: 1 };
      return { t: 'bool', v: this.truthy(this.eval(e.r), e.r) ? 1 : 0 };
    }
    let shiftLeft: Val | undefined;
    if (op === '<<' || op === '>>') {
      shiftLeft = this.eval(e.l);
      if (shiftLeft.t === 'stream') return op === '<<' ? this.streamOut(shiftLeft, e) : this.streamIn(shiftLeft, e);
    }
    if (op === 'in' || op === 'not in') {
      const needle = this.eval(e.l);
      const hay = this.eval(e.r);
      let found = false;
      const hs = this.strOf(hay);
      if (hs !== null) found = hs.includes(this.strOf(needle) ?? '');
      else if (hay.t === 'obj') found = hay.o.items.some((x) => this.equalVals(x, needle));
      else this.fail({ category: 'compile', title: `'in' needs a list or a string on the right side`, line: e.loc.line });
      const res = op === 'in' ? found : !found;
      this.ev({ type: 'compare', text: this.text(e), left: this.fmt(needle), op, right: this.fmt(hay), result: res, cells: [] });
      return { t: 'bool', v: res ? 1 : 0 };
    }
    const isCmp = ['<', '>', '<=', '>=', '==', '!='].includes(op);
    const L = shiftLeft ? { v: shiftLeft } : this.evalOperand(e.l);
    const R = this.evalOperand(e.r);
    const a = L.v;
    const b = R.v;
    if (isCmp) {
      let res: boolean;
      const sa = this.strOf(a), sb = this.strOf(b);
      if (sa !== null && sb !== null) {
        res = this.cmp(op, sa < sb ? -1 : sa > sb ? 1 : 0);
        if (this.java && (op === '==' || op === '!=') && a.t === 'obj' && b.t === 'obj') {
          this.warnOnce(`streq${e.loc.line}`, {
            category: 'logic',
            title: 'Comparing Strings with == in Java',
            line: e.loc.line,
            doing: `\`${this.text(e)}\` checks whether both sides are the SAME String object, not whether they contain the same text. It can be false even when the text is equal.`,
            should: 'Compare String contents with .equals().',
            hint: `Use ${this.text(e.l)}.equals(${this.text(e.r)})`,
          });
        }
      } else if (this.py && (op === '==' || op === '!=') && (a.t === 'obj' || b.t === 'obj' || a.t === 'void' || b.t === 'void')) {
        const eq = this.equalVals(a, b);
        res = op === '==' ? eq : !eq;
      } else {
        if (sa !== null || sb !== null) {
          const isCharVsStr = (sa !== null && b.t === 'char') || (sb !== null && a.t === 'char');
          this.fail({
            category: 'compile',
            title: `Cannot compare ${sa !== null ? 'a string' : a.t} with ${sb !== null ? 'a string' : b.t}`,
            line: e.loc.line,
            doing: `\`${this.text(e)}\` compares two different kinds of values.`,
            hint: isCharVsStr ? "Single characters use single quotes: s[i] == 'a', not \"a\"." : 'Compare values of the same type.',
          });
        }
        const x = this.num(a, e.l), y = this.num(b, e.r);
        res = this.cmp(op, x < y ? -1 : x > y ? 1 : 0);
      }
      const cells = [L, R].filter((s) => (s as { cell?: unknown }).cell).map((s) => (s as { cell: { obj: number; idx: number } }).cell);
      if (cells.length) this.counters.comparisons++;
      this.ev({ type: 'compare', text: this.text(e), left: this.fmt(a), op, right: this.fmt(b), result: res, cells });
      return { t: 'bool', v: res ? 1 : 0 };
    }
    // python list operations
    if (this.py && a.t === 'obj' && a.o.kind !== 'string') {
      if (op === '+' && b.t === 'obj') return { t: 'obj', o: this.newObj('vector', T('dyn'), [...a.o.items, ...b.o.items]) };
      if (op === '*' && isNum(b)) {
        const items: Val[] = [];
        for (let k = 0; k < b.v; k++) for (const x of a.o.items) items.push(x.t === 'obj' ? x : x);
        return { t: 'obj', o: this.newObj('vector', T('dyn'), items) };
      }
    }
    if (this.py && op === '*' && (this.strOf(a) !== null || this.strOf(b) !== null) && (isNum(a) || isNum(b))) {
      const str = this.strOf(a) ?? this.strOf(b)!;
      return this.makeString(str.repeat(Math.max(0, isNum(a) ? a.v : (b as { v: number }).v)));
    }
    // string concatenation
    if (op === '+') {
      const sa = this.strOf(a), sb = this.strOf(b);
      if (this.java && (sa !== null || sb !== null)) return this.makeString((sa ?? this.outText(a)) + (sb ?? this.outText(b)));
      if (this.py && (sa !== null) !== (sb !== null)) {
        this.fail({
          category: 'runtime',
          title: `TypeError: can only concatenate str (not "${this.typeName(T('dyn'), sa !== null ? b : a)}") to str`,
          line: e.loc.line,
          doing: `\`${this.text(e)}\` adds text and a number. Python does not convert numbers to text automatically.`,
          hint: `Convert the number first: str(${this.text(sa !== null ? e.r : e.l)}), or print them separately: print(a, b).`,
        });
      }
      if (sa !== null || sb !== null) {
        if (a.t === 'str' && b.t === 'str') this.fail({ category: 'compile', title: 'Cannot add two string literals', line: e.loc.line, hint: 'Make one of them a string: string("a") + "b".' });
        const part = (v: Val, s: string | null) => (s !== null ? s : v.t === 'char' ? String.fromCharCode(v.v) : null);
        const pa = part(a, sa), pb = part(b, sb);
        if (pa === null || pb === null) this.fail({ category: 'compile', title: 'Cannot add a number to a string', line: e.loc.line, hint: 'Use to_string(number) to convert the number to text first.' });
        return this.makeString(pa + pb);
      }
    }
    if (op === '+' && a.t === 'obj' && a.o.kind === 'array') return { t: 'iter', o: a.o, i: this.num(b, e.r) };
    if ((op === '+' || op === '-') && a.t === 'iter') return { t: 'iter', o: a.o, i: a.i + (op === '+' ? 1 : -1) * this.num(b, e.r) };
    if (op === '-' && a.t === 'iter' && b.t === 'iter') return { t: 'int', v: a.i - (b as { i: number }).i };
    const x = this.num(a, e.l), y = this.num(b, e.r);
    let t = this.promote(a, b);
    if (this.py) {
      if (op === '**') return { t: t === 'double' || y < 0 ? 'double' : 'int', v: Math.pow(x, y) };
      if ((op === '/' || op === '//' || op === '%') && y === 0) {
        this.fail({
          category: 'runtime',
          title: `ZeroDivisionError in \`${this.text(e)}\``,
          line: e.loc.line,
          doing: `\`${this.text(e.r)}\` is 0, and Python cannot divide by zero.`,
          hint: `Check that ${this.text(e.r)} is not 0 before dividing.`,
        });
      }
      if (op === '/') return { t: 'double', v: x / y };
      if (op === '//') return { t, v: Math.floor(x / y) };
      if (op === '%') return { t, v: ((x % y) + y) % y };
      if (t === 'int' && (a.t === 'bool' || b.t === 'bool')) t = 'int';
    }
    if (op === '/' || op === '%') {
      if (y === 0 && t !== 'double') {
        this.fail({
          category: 'runtime',
          title: `Division by zero in \`${this.text(e)}\``,
          line: e.loc.line,
          doing: `\`${this.text(e.r)}\` is 0, and dividing an integer by 0 crashes the program.`,
          should: 'The divisor must never be 0.',
          hint: `Check that ${this.text(e.r)} cannot be 0 before dividing (e.g. if (${this.text(e.r)} != 0) ...).`,
        });
      }
      if (op === '%') {
        if (t === 'double') this.fail({ category: 'compile', title: '% cannot be used with double values', line: e.loc.line, hint: 'Use integers with %, or fmod() for doubles.' });
        return { t, v: x % y };
      }
      return { t, v: t === 'double' ? x / y : Math.trunc(x / y) };
    }
    const f = Interpreter.ARITH[op];
    if (!f) this.fail({ category: 'compile', title: `Operator ${op} is not supported here`, line: e.loc.line });
    return { t, v: this.wrapInt(f(x, y), t, e) };
  }

  private equalVals(a: Val, b: Val): boolean {
    const sa = this.strOf(a), sb = this.strOf(b);
    if (sa !== null || sb !== null) return sa === sb;
    if (a.t === 'void' || b.t === 'void') return a.t === b.t;
    if (a.t === 'obj' && b.t === 'obj') return a.o.items.length === b.o.items.length && a.o.items.every((x, i) => this.equalVals(x, b.o.items[i]));
    if (isNum(a) && isNum(b)) return a.v === b.v;
    return false;
  }

  private evalTupleAssign(e: Expr & { kind: 'TupleAssign' }): Val {
    const t = e.targets;
    // a, b = b, a  →  a real swap
    if (t.length === 2 && e.values.length === 2 && this.text(t[0]) === this.text(e.values[1]) && this.text(t[1]) === this.text(e.values[0])) {
      return this.doSwap(t[0], t[1]);
    }
    let vals: Val[];
    if (e.values.length === 1) {
      const v = this.eval(e.values[0]);
      if (v.t !== 'obj' || v.o.items.length !== t.length) {
        this.fail({
          category: 'runtime',
          title: `ValueError: expected ${t.length} values to unpack`,
          line: e.loc.line,
          doing: `\`${this.text(e.values[0])}\` produced ${v.t === 'obj' ? v.o.items.length + ' values' : 'a single value'}, but ${t.length} variables are waiting for them.`,
          hint: 'Make sure the input line contains exactly as many values as variables on the left.',
        });
      }
      vals = v.o.items.map((x) => (x.t === 'char' ? this.makeString(String.fromCharCode(x.v)) : x));
    } else vals = e.values.map((x) => this.eval(x));
    t.forEach((target, k) => {
      const lv = this.lvalue(target, true);
      const { neu } = this.write(lv.box, vals[k], lv.type, target, lv.text);
      this.notes.push(`${lv.text} = ${this.fmt(neu)}`);
    });
    return { t: 'void' };
  }

  private iterValues(v: Val, node: Expr): Val[] {
    if (v.t === 'obj') return v.o.kind === 'string' ? v.o.items.map((c) => this.makeString(String.fromCharCode((c as { v: number }).v))) : [...v.o.items];
    if (v.t === 'str') return [...v.v].map((c) => this.makeString(c));
    this.fail({ category: 'runtime', title: `TypeError: \`${this.text(node)}\` is not iterable`, line: node.loc.line });
  }

  private evalListComp(e: Expr & { kind: 'ListComp' }): Val {
    const src = this.iterValues(this.eval(e.iter), e.iter);
    const scope = new Map<string, Cell>();
    this.frame.scopes.push(scope);
    const items: Val[] = [];
    try {
      for (const v of src) {
        this.tick();
        scope.set(e.varName, { name: e.varName, type: T('dyn'), box: { kind: 'var', val: v }, isRef: false });
        if (e.cond && !this.truthy(this.eval(e.cond), e.cond)) continue;
        const r = this.eval(e.elt);
        items.push(r.t === 'str' ? this.makeString(r.v) : r);
      }
    } finally {
      this.frame.scopes.pop();
    }
    return { t: 'obj', o: this.newObj('vector', T('dyn'), items) };
  }

  private cmp(op: string, c: number): boolean {
    switch (op) {
      case '<': return c < 0;
      case '>': return c > 0;
      case '<=': return c <= 0;
      case '>=': return c >= 0;
      case '==': return c === 0;
      default: return c !== 0;
    }
  }

  private streamOut(_s: Val, e: Expr & { kind: 'Binary' }): Val {
    const v = this.eval(e.r);
    let text = '';
    if (v.t === 'manip') {
      if (v.m === 'endl') text = '\n';
      else if (v.m === 'fixed') this.fixed = true;
      else if (v.m === 'prec') this.precision = v.n ?? 6;
    } else if (v.t === 'stream') {
      this.fail({ category: 'compile', title: 'Cannot print cin/cout itself', line: e.loc.line, hint: 'Did you write cout << cout? Check the << chain.' });
    } else {
      text = this.outText(v);
    }
    this.writeOut(text);
    return { t: 'stream', s: 'cout' };
  }

  private readToken(): string | null {
    const s = this.input;
    while (this.inputPos < s.length && /\s/.test(s[this.inputPos])) this.inputPos++;
    if (this.inputPos >= s.length) return null;
    let tok = '';
    while (this.inputPos < s.length && !/\s/.test(s[this.inputPos])) tok += s[this.inputPos++];
    return tok;
  }

  private noInput(target: string): never {
    if (this.interactive) throw new NeedInputSig(target);
    this.fail({
      category: 'runtime',
      title: `The program wants input for \`${target}\`, but there is no more input`,
      doing: `The program is waiting to read a value for ${target}, but no more input was provided.`,
      should: 'Provide every value your program reads, in the same order the program reads them.',
      hint: 'Type the value in the console when the program asks for it.',
    });
  }

  private streamIn(_s: Val, e: Expr & { kind: 'Binary' }): Val {
    const lv = this.lvalue(e.r);
    const target = this.text(e.r);
    const t = lv.type;
    let val: Val;
    if (t.name === 'char') {
      while (this.inputPos < this.input.length && /\s/.test(this.input[this.inputPos])) this.inputPos++;
      if (this.inputPos >= this.input.length) this.noInput(target);
      val = { t: 'char', v: this.input.charCodeAt(this.inputPos++) };
    } else {
      const tok = this.readToken();
      if (tok === null) this.noInput(target);
      if (t.name === 'string') val = this.makeString(tok);
      else {
        const x = Number(tok);
        if (!isFinite(x)) {
          this.fail({ category: 'runtime', title: `Input "${tok}" is not a number`, doing: `cin >> ${target} expected a ${typeToString(t)}, but the next input value is "${tok}".`, hint: 'Type a number when the program asks for it.' });
        }
        val = { t: 'double', v: x };
      }
    }
    const { neu } = this.write(lv.box, val, t, e.r, target);
    this.ev({ type: 'input', text: this.fmt(neu), target });
    this.notes.push(`read ${this.fmt(neu)} from input into ${target}`);
    return { t: 'stream', s: 'cin' };
  }

  private evalAssign(e: Expr & { kind: 'Assign' }): Val {
    const lv = this.lvalue(e.target, true);
    this.currentTarget = this.text(e.target);
    let v: Val;
    if (e.op === '=') {
      if (e.value.kind === 'InitList' && (lv.type.name === 'vector')) v = this.fromInitList(lv.type, e.value);
      else v = this.eval(e.value);
      if (lv.type.name === 'array') {
        this.fail({ category: 'compile', title: 'Arrays cannot be assigned as a whole', line: e.loc.line, hint: 'Copy element by element in a loop, or use vector<int> which supports =.' });
      }
    } else {
      const cur = this.read(lv.box);
      if (cur.t === 'undef') this.uninitError(e.target);
      const bop = e.op.slice(0, -1);
      v = this.evalBinary({ kind: 'Binary', op: bop, l: { kind: '__val', v: cur, loc: e.target.loc } as unknown as Expr, r: e.value, loc: e.loc });
    }
    const before = this.text(e.target);
    const { old, neu } = this.write(lv.box, v, lv.type, e.value, lv.text);
    const shown = lv.box.kind === 'elem' ? `${lv.text}` : before;
    if (e.op === '=') this.notes.push(`${shown} = ${this.fmt(neu)}${lv.box.kind === 'elem' && old.t !== 'undef' ? ` (was ${this.fmt(old)})` : ''}`);
    else this.notes.push(`${before} ${e.op} ${this.text(e.value)} → ${shown} is now ${this.fmt(neu)}`);
    return neu;
  }

  // ------------------------------------------------------------ calls
  private doSwap(x: Expr, y: Expr): Val {
        const a = this.lvalue(x);
        const b = this.lvalue(y);
        const va = this.read(a.box), vb = this.read(b.box);
        if (va.t === 'undef') this.uninitError(x);
        if (vb.t === 'undef') this.uninitError(y);
        const setRaw = (box: Box, v: Val) => {
          if (box.kind === 'var') box.val = v;
          else {
            box.o.items[box.i] = v;
            box.o.version++;
          }
        };
        setRaw(a.box, vb);
        setRaw(b.box, va);
        if (a.box.kind === 'elem' && b.box.kind === 'elem' && a.box.o === b.box.o) {
          if (a.box.i !== b.box.i) {
            this.counters.swaps++;
            this.ev({ type: 'swap', obj: a.box.o.id, i: a.box.i, j: b.box.i });
          }
        } else {
          for (const [bx, nv, ov] of [[a.box, vb, va], [b.box, va, vb]] as [Box, Val, Val][]) {
            if (bx.kind === 'elem') this.ev({ type: 'write', obj: bx.o.id, idx: bx.i, old: this.fmt(ov), val: this.fmt(nv) });
          }
        }
        this.notes.push(`${this.py ? `${a.text}, ${b.text} = ${b.text}, ${a.text}` : `swap(${a.text}, ${b.text})`} → exchanged ${this.fmt(va)} and ${this.fmt(vb)}`);
        return { t: 'void' };
        }

  private evalCall(e: Expr & { kind: 'Call' }): Val {
    const fn = this.funcs.get(e.name);
    if (fn) {
      if (fn.params.length !== e.args.length) {
        this.fail({ category: 'compile', title: `${e.name}() expects ${fn.params.length} argument(s) but got ${e.args.length}`, line: e.loc.line });
      }
      const args = e.args.map((a, i) => {
        const p = fn.params[i];
        if (p.type.ref && (a.kind === 'Ident' || a.kind === 'Index')) {
          const lv = this.lvalue(a);
          return { box: lv.box, text: this.text(a), node: a };
        }
        return { val: this.eval(a), text: this.text(a), node: a };
      });
      const savedNotes = this.notes;
      this.notes = [];
      // flush pending events of the caller (e.g. comparisons) so they don't attach to the callee's first step
      const line = this.currentLine;
      const r = this.callFunction(fn, args, e.loc.line);
      this.currentLine = line;
      this.notes = savedNotes;
      if (fn.ret.name !== 'void') this.notes.push(`${e.name}(${args.map((a) => this.argDisplayShort(a)).join(', ')}) returned ${this.fmt(r)}`);
      return r;
    }
    return this.builtin(e);
  }

  private argDisplayShort(a: { val?: Val; box?: Box; text: string }): string {
    const v = a.val;
    if (v && (isNum(v) || v.t === 'str')) return this.fmt(v);
    return a.text;
  }

  private iterArgs(a: Expr, b: Expr): { o: Obj; from: number; to: number } {
    const x = this.eval(a), y = this.eval(b);
    const toIt = (v: Val, ex: Expr): { o: Obj; i: number } => {
      if (v.t === 'iter') return v;
      if (v.t === 'obj') return { o: v.o, i: 0 };
      this.fail({ category: 'compile', title: `\`${this.text(ex)}\` is not a range`, line: ex.loc.line, hint: 'Use v.begin(), v.end() for vectors or arr, arr + n for arrays.' });
    };
    const ia = toIt(x, a), ib = toIt(y, b);
    if (ia.o !== ib.o) this.fail({ category: 'runtime', title: 'Begin and end refer to different containers', line: a.loc.line });
    if (ia.i < 0 || ib.i > ia.o.items.length || ia.i > ib.i) {
      this.fail({ category: 'out-of-bounds', title: `Range [${ia.i}, ${ib.i}) is outside the container (size ${ia.o.items.length})`, line: a.loc.line, hint: 'Make sure the end position is at most n.' });
    }
    return { o: ia.o, from: ia.i, to: ib.i };
  }

  private builtin(e: Expr & { kind: 'Call' }): Val {
    const A = e.args;
    const numArg = (k: number) => {
      const v = this.eval(A[k]);
      return { v, x: this.num(v, A[k]) };
    };
    const need = (n: number) => {
      if (A.length !== n) this.fail({ category: 'compile', title: `${e.name}() expects ${n} argument(s) but got ${A.length}`, line: e.loc.line });
    };
    const special = this.langBuiltin(e);
    if (special) return special;
    switch (e.name) {
      case 'swap':
        need(2);
        return this.doSwap(A[0], A[1]);
      case 'min':
      case 'max': {
        let vals: Val[];
        if (A.length === 1 && A[0].kind === 'InitList') vals = A[0].items.map((x) => this.eval(x));
        else {
          need(2);
          vals = [this.eval(A[0]), this.eval(A[1])];
        }
        let best = vals[0];
        for (const v of vals.slice(1)) {
          const x = this.num(v, e), y = this.num(best, e);
          if (e.name === 'min' ? x < y : x > y) best = v;
        }
        const t = vals.reduce<NumT>((acc, v) => this.promote({ t: acc, v: 0 }, v), 'int');
        return { t, v: this.num(best, e) };
      }
      case 'abs':
      case 'fabs':
      case 'llabs': {
        const { v, x } = numArg(0);
        return { t: v.t === 'double' ? 'double' : (v as { t: NumT }).t === 'll' ? 'll' : 'int', v: Math.abs(x) };
      }
      case 'pow':
        return { t: 'double', v: Math.pow(numArg(0).x, numArg(1).x) };
      case 'sqrt':
        return { t: 'double', v: Math.sqrt(numArg(0).x) };
      case 'floor':
        return { t: 'double', v: Math.floor(numArg(0).x) };
      case 'ceil':
        return { t: 'double', v: Math.ceil(numArg(0).x) };
      case 'log2':
        return { t: 'double', v: Math.log2(numArg(0).x) };
      case 'log':
        return { t: 'double', v: Math.log(numArg(0).x) };
      case 'setprecision':
        return { t: 'manip', m: 'prec', n: numArg(0).x };
      case 'to_string': {
        const v = this.eval(A[0]);
        return this.makeString(v.t === 'double' ? v.v.toFixed(6) : String(this.num(v, A[0])));
      }
      case 'stoi':
      case 'stoll': {
        const s = this.strOf(this.eval(A[0])) ?? '';
        const x = parseInt(s, 10);
        if (isNaN(x)) this.fail({ category: 'runtime', title: `stoi("${s}"): not a number`, line: e.loc.line });
        return { t: e.name === 'stoi' ? 'int' : 'll', v: x };
      }
      case 'isalpha': case 'isdigit': case 'isupper': case 'islower': case 'isalnum': case 'isspace': {
        const c = String.fromCharCode(numArg(0).x);
        const re = { isalpha: /[A-Za-z]/, isdigit: /[0-9]/, isupper: /[A-Z]/, islower: /[a-z]/, isalnum: /[A-Za-z0-9]/, isspace: /\s/ }[e.name]!;
        return { t: 'bool', v: re.test(c) ? 1 : 0 };
      }
      case 'tolower':
      case 'toupper': {
        const c = String.fromCharCode(numArg(0).x);
        return { t: 'char', v: (e.name === 'tolower' ? c.toLowerCase() : c.toUpperCase()).charCodeAt(0) };
      }
      case 'sort':
      case 'reverse': {
        if (A.length < 2) need(2);
        const { o, from, to } = this.iterArgs(A[0], A[1]);
        const part = o.items.slice(from, to);
        if (e.name === 'sort') {
          const desc = A[2] && this.eval(A[2]).t === 'cmp' && (this.eval(A[2]) as { name: string }).name === 'greater';
          part.forEach((v, k) => v.t === 'undef' && this.fail({ category: 'uninitialized', title: `Element ${from + k} is uninitialized and cannot be sorted`, line: e.loc.line }));
          part.sort((p, q) => {
            const sp = this.strOf(p), sq = this.strOf(q);
            const c = sp !== null && sq !== null ? (sp < sq ? -1 : sp > sq ? 1 : 0) : (p as { v: number }).v - (q as { v: number }).v;
            return desc ? -c : c;
          });
        } else part.reverse();
        for (let k = from; k < to; k++) {
          const old = o.items[k];
          o.items[k] = part[k - from];
          this.ev({ type: 'write', obj: o.id, idx: k, old: this.fmt(old), val: this.fmt(o.items[k]) });
        }
        o.version++;
        this.notes.push(`${e.name}(${this.text(A[0])}, ${this.text(A[1])}) → ${this.fmt({ t: 'obj', o })}`);
        return { t: 'void' };
      }
      case 'fill': {
        const { o, from, to } = this.iterArgs(A[0], A[1]);
        const v = this.coerce(this.eval(A[2]), o.elem, A[2]);
        for (let k = from; k < to; k++) o.items[k] = this.clone(v);
        o.version++;
        this.notes.push(`filled positions ${from}..${to - 1} with ${this.fmt(v)}`);
        return { t: 'void' };
      }
      case 'memset': {
        const v = this.eval(A[0]);
        const b = numArg(1).x;
        if (v.t !== 'obj' || v.o.kind !== 'array') this.fail({ category: 'compile', title: 'memset() needs an array', line: e.loc.line });
        const fillVal = b === -1 ? -1 : b === 0 ? 0 : b;
        const rec = (o: Obj) => {
          o.items = o.items.map((x) => (x.t === 'obj' ? (rec(x.o), x) : { t: (o.elem.name === 'array' ? 'int' : o.elem.name) as NumT, v: fillVal }));
          o.version++;
        };
        rec(v.o);
        this.notes.push(`memset ${this.text(A[0])} to ${fillVal}`);
        return { t: 'void' };
      }
      case 'getline': {
        const lv = this.lvalue(A[1]);
        if (this.inputPos >= this.input.length) this.noInput(this.text(A[1]));
        let line = '';
        while (this.inputPos < this.input.length && this.input[this.inputPos] !== '\n') line += this.input[this.inputPos++];
        this.inputPos++;
        this.write(lv.box, this.makeString(line.replace(/\r$/, '')), lv.type, A[1], lv.text);
        this.notes.push(`read line "${line}" into ${lv.text}`);
        return { t: 'stream', s: 'cin' };
      }
    }
    this.fail({
      category: 'compile',
      title: `Function '${e.name}' is not defined`,
      line: e.loc.line,
      hint: `Define ${e.name}() above main, or check the spelling.`,
    });
  }

  // ============================================================ multi-language support
  private writeOut(text: string) {
    if (!text) return;
    this.output += text;
    if (this.output.length > 200_000) this.fail({ category: 'runtime', title: 'Too much output', hint: 'The program printed more than 200,000 characters — probably printing inside an infinite loop.' });
    this.ev({ type: 'output', text });
    const shown = text.replace(/\n/g, '↵');
    const last = this.notes[this.notes.length - 1];
    if (last && last.startsWith('printed "')) this.notes[this.notes.length - 1] = last.slice(0, -1) + shown + '"';
    else this.notes.push(`printed "${shown}"`);
  }

  private readLine(target: string): string {
    if (this.inputPos >= this.input.length) this.noInput(target);
    let line = '';
    while (this.inputPos < this.input.length && this.input[this.inputPos] !== '\n') line += this.input[this.inputPos++];
    this.inputPos++;
    return line.replace(/\r$/, '');
  }

  private readNumberToken(target: string, kind: 'int' | 'double'): number {
    const tok = this.readToken();
    if (tok === null) this.noInput(target);
    const x = Number(tok);
    if (!isFinite(x) || (kind === 'int' && !/^[-+]?\d+$/.test(tok))) {
      this.fail({
        category: 'runtime',
        title: this.java ? `InputMismatchException: "${tok}" is not ${kind === 'int' ? 'an integer' : 'a number'}` : `Input "${tok}" is not ${kind === 'int' ? 'an integer' : 'a number'}`,
        doing: `The program tried to read ${kind === 'int' ? 'an integer' : 'a number'} into ${target}, but you typed "${tok}".`,
        hint: 'Type a value of the right kind, in the order the program asks for it.',
      });
    }
    return x;
  }

  private recordInput(v: Val, target: string) {
    this.ev({ type: 'input', text: this.fmt(v), target });
    this.notes.push(`read ${this.fmt(v)} from input into ${target}`);
  }

  /** printf-style formatting (C printf, Java printf / String.format) */
  private formatPrintf(fmt: string, args: Expr[], node: Expr): string {
    let k = 0;
    return fmt.replace(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?(hh|h|ll|l|L)?([diufFeEgGxXcsbn%])/g, (_m, flags: string, width: string | undefined, prec: string | undefined, _len, conv: string) => {
      if (conv === '%') return '%';
      if (conv === 'n') return '\n';
      const ex = args[k++];
      if (!ex) this.fail({ category: 'runtime', title: `Format string needs more values than were given`, line: node.loc.line, hint: `Each %${conv} needs one matching value after the format string.` });
      const v = this.eval(ex);
      let out: string;
      switch (conv) {
        case 'd':
        case 'i':
        case 'u':
          if (v.t === 'double' && this.java) this.fail({ category: 'runtime', title: 'IllegalFormatConversionException: %d cannot format a double', line: node.loc.line, hint: 'Use %f (or %.2f) for double values.' });
          out = String(Math.trunc(this.num(v, ex)));
          break;
        case 'f':
        case 'F':
          out = this.num(v, ex).toFixed(prec !== undefined ? Number(prec) : 6);
          break;
        case 'e':
        case 'E':
          out = this.num(v, ex).toExponential(prec !== undefined ? Number(prec) : 6);
          break;
        case 'g':
        case 'G':
          out = formatDouble(this.num(v, ex), prec !== undefined ? Number(prec) : 6);
          break;
        case 'x':
        case 'X':
          out = (this.num(v, ex) >>> 0).toString(16);
          if (conv === 'X') out = out.toUpperCase();
          break;
        case 'c':
          out = isNum(v) ? String.fromCharCode(v.v) : this.strOf(v) ?? '';
          break;
        case 'b':
          out = this.truthy(v, ex) ? 'true' : 'false';
          break;
        default: {
          // %s
          if (v.t === 'obj' && v.o.kind === 'array' && v.o.elem.name === 'char') {
            const end = v.o.items.findIndex((c) => (c as { v: number }).v === 0);
            out = v.o.items.slice(0, end < 0 ? undefined : end).map((c) => String.fromCharCode((c as { v: number }).v)).join('');
          } else out = this.strOf(v) ?? this.outText(v);
        }
      }
      if (width && out.length < Number(width)) out = flags.includes('-') ? out.padEnd(Number(width)) : out.padStart(Number(width), flags.includes('0') && conv !== 's' ? '0' : ' ');
      return out;
    });
  }

  private sortObj(o: Obj, from: number, to: number, desc: boolean, line: number) {
    const part = o.items.slice(from, to);
    part.forEach((v, k) => v.t === 'undef' && this.fail({ category: 'uninitialized', title: `Element ${from + k} is uninitialized and cannot be sorted`, line }));
    part.sort((p, q) => {
      const sp = this.strOf(p), sq = this.strOf(q);
      const c = sp !== null && sq !== null ? (sp < sq ? -1 : sp > sq ? 1 : 0) : (p as { v: number }).v - (q as { v: number }).v;
      return desc ? -c : c;
    });
    for (let k = from; k < to; k++) {
      const old = o.items[k];
      o.items[k] = part[k - from];
      this.ev({ type: 'write', obj: o.id, idx: k, old: this.fmt(old), val: this.fmt(o.items[k]) });
    }
    o.version++;
  }

  private objArg(e: Expr, what: string): Obj {
    const v = this.eval(e);
    if (v.t !== 'obj') this.fail({ category: 'compile', title: `${what} needs an array or list, but \`${this.text(e)}\` is a single value`, line: e.loc.line });
    return v.o;
  }

  private pyConvert(fn: string, v: Val, node: Expr): Val {
    const s = this.strOf(v);
    switch (fn) {
      case 'int': {
        if (s !== null) {
          const t = s.trim();
          if (!/^[-+]?\d+$/.test(t)) {
            this.fail({
              category: 'runtime',
              title: `ValueError: invalid literal for int(): '${s}'`,
              line: node.loc.line,
              doing: `int() was given the text "${s}", which is not a whole number.`,
              hint: s.trim().includes(' ') ? 'The line contains several values. Split it first: list(map(int, input().split()))' : 'Type a whole number such as 42.',
            });
          }
          return { t: 'int', v: parseInt(t, 10) };
        }
        return { t: 'int', v: Math.trunc(this.num(v, node)) };
      }
      case 'float': {
        if (s !== null) {
          const x = Number(s.trim());
          if (s.trim() === '' || !isFinite(x)) this.fail({ category: 'runtime', title: `ValueError: could not convert string to float: '${s}'`, line: node.loc.line });
          return { t: 'double', v: x };
        }
        return { t: 'double', v: this.num(v, node) };
      }
      case 'str':
        return this.makeString(s ?? this.outText(v));
      case 'bool':
        return { t: 'bool', v: this.truthy(v, node) ? 1 : 0 };
    }
    this.fail({ category: 'unsupported', title: `map(${fn}, ...) is not supported`, line: node.loc.line, hint: 'Supported: map(int, ...), map(float, ...), map(str, ...).' });
  }

  private langBuiltin(e: Expr & { kind: 'Call' }): Val | undefined {
    const A = e.args;
    const name = e.name;
    // ---------- C / C++ stdio
    if (name === 'printf' && !this.py && !this.java) {
      const f = this.strOf(this.eval(A[0])) ?? '';
      this.writeOut(this.formatPrintf(f, A.slice(1), e));
      return { t: 'int', v: 0 };
    }
    if (name === 'puts') {
      this.writeOut((this.strOf(this.eval(A[0])) ?? '') + '\n');
      return { t: 'int', v: 0 };
    }
    if (name === 'strlen') {
      const v = this.eval(A[0]);
      if (v.t === 'obj') {
        const end = v.o.items.findIndex((c) => isNum(c) && c.v === 0);
        return { t: 'int', v: end < 0 ? v.o.items.length : end };
      }
      return { t: 'int', v: (this.strOf(v) ?? '').length };
    }
    if (name === 'scanf' && !this.py && !this.java) {
      const f = this.strOf(this.eval(A[0])) ?? '';
      const specs = [...f.matchAll(/%(\d+)?(hh|h|ll|l|L)?([dicsfeg])/g)];
      let count = 0;
      specs.forEach((m, k) => {
        const arg = A[k + 1];
        if (!arg) this.fail({ category: 'runtime', title: 'scanf has more % specifiers than variables', line: e.loc.line });
        const conv = m[3];
        if (conv === 's') {
          const target = arg.kind === 'Unary' && arg.op === '&' ? arg.arg : arg;
          const o = this.objArg(target, 'scanf("%s")');
          const tok = this.readToken();
          if (tok === null) this.noInput(this.text(target));
          if (tok.length + 1 > o.items.length) this.fail({ category: 'out-of-bounds', title: `Input "${tok}" is too long for ${this.text(target)}[${o.items.length}]`, line: e.loc.line, hint: 'Make the char array bigger (it also needs room for the terminating \\0).' });
          [...tok, '\0'].forEach((c, i) => (o.items[i] = { t: 'char', v: c.charCodeAt(0) }));
          o.version++;
          this.recordInput(this.makeString(tok), this.text(target));
        } else {
          if (!(arg.kind === 'Unary' && arg.op === '&')) {
            this.fail({
              category: 'runtime',
              title: `scanf needs the address of the variable: &${this.text(arg)}`,
              line: e.loc.line,
              doing: `scanf("%${conv}", ${this.text(arg)}) passes the VALUE of ${this.text(arg)}, so scanf does not know where to store the input. In real C this crashes.`,
              hint: `Write scanf("%${conv}", &${this.text(arg)});`,
            });
          }
          const lv = this.lvalue(arg.arg);
          let v: Val;
          if (conv === 'c') {
            if (this.inputPos >= this.input.length) this.noInput(lv.text);
            v = { t: 'char', v: this.input.charCodeAt(this.inputPos++) };
          } else v = { t: conv === 'd' || conv === 'i' ? 'int' : 'double', v: this.readNumberToken(lv.text, conv === 'd' || conv === 'i' ? 'int' : 'double') };
          const { neu } = this.write(lv.box, v, lv.type, arg, lv.text);
          this.recordInput(neu, lv.text);
        }
        count++;
      });
      return { t: 'int', v: count };
    }
    // ---------- Java
    if (this.java) {
      switch (name) {
        case 'System.out.println':
          this.writeOut((A[0] ? this.outText(this.eval(A[0])) : '') + '\n');
          return { t: 'void' };
        case 'System.out.print':
          this.writeOut(this.outText(this.eval(A[0])));
          return { t: 'void' };
        case 'System.out.printf':
        case 'System.out.format':
          this.writeOut(this.formatPrintf(this.strOf(this.eval(A[0])) ?? '', A.slice(1), e));
          return { t: 'void' };
        case 'String.format':
          return this.makeString(this.formatPrintf(this.strOf(this.eval(A[0])) ?? '', A.slice(1), e));
        case 'Arrays.sort': {
          const o = this.objArg(A[0], 'Arrays.sort');
          const from = A[1] ? this.num(this.eval(A[1]), A[1]) : 0;
          const to = A[2] ? this.num(this.eval(A[2]), A[2]) : o.items.length;
          this.sortObj(o, from, to, false, e.loc.line);
          this.notes.push(`Arrays.sort(${this.text(A[0])}) → ${this.fmt({ t: 'obj', o })}`);
          return { t: 'void' };
        }
        case 'Collections.sort':
        case 'Collections.reverse': {
          const o = this.objArg(A[0], name);
          if (name === 'Collections.sort') this.sortObj(o, 0, o.items.length, false, e.loc.line);
          else {
            o.items.reverse();
            o.version++;
          }
          this.notes.push(`${name}(${this.text(A[0])}) → ${this.fmt({ t: 'obj', o })}`);
          return { t: 'void' };
        }
        case 'Arrays.toString':
          return this.makeString(this.listText(this.objArg(A[0], 'Arrays.toString')));
        case 'Arrays.fill': {
          const o = this.objArg(A[0], 'Arrays.fill');
          const v = this.coerce(this.eval(A[1]), o.elem, A[1]);
          o.items = o.items.map(() => v);
          o.version++;
          this.notes.push(`filled ${this.text(A[0])} with ${this.fmt(v)}`);
          return { t: 'void' };
        }
        case 'Integer.parseInt':
        case 'Long.parseLong': {
          const s = (this.strOf(this.eval(A[0])) ?? '').trim();
          if (!/^[-+]?\d+$/.test(s)) this.fail({ category: 'runtime', title: `NumberFormatException: For input string: "${s}"`, line: e.loc.line });
          return { t: name === 'Integer.parseInt' ? 'int' : 'll', v: parseInt(s, 10) };
        }
        case 'Double.parseDouble':
          return { t: 'double', v: Number(this.strOf(this.eval(A[0]))) };
        case 'String.valueOf':
        case 'Integer.toString':
          return this.makeString(this.outText(this.eval(A[0])));
        case 'Character.isDigit':
        case 'Character.isLetter':
        case 'Character.isUpperCase':
        case 'Character.isLowerCase':
        case 'Character.isLetterOrDigit':
        case 'Character.isWhitespace': {
          const c = String.fromCharCode(this.num(this.eval(A[0]), A[0]));
          const re = { isDigit: /[0-9]/, isLetter: /[A-Za-z]/, isUpperCase: /[A-Z]/, isLowerCase: /[a-z]/, isLetterOrDigit: /[A-Za-z0-9]/, isWhitespace: /\s/ }[name.split('.')[1]]!;
          return { t: 'bool', v: re.test(c) ? 1 : 0 };
        }
        case 'Character.toUpperCase':
        case 'Character.toLowerCase': {
          const c = String.fromCharCode(this.num(this.eval(A[0]), A[0]));
          return { t: 'char', v: (name.endsWith('UpperCase') ? c.toUpperCase() : c.toLowerCase()).charCodeAt(0) };
        }
      }
      if (name.startsWith('Math.')) {
        const inner = name.slice(5);
        if (['max', 'min', 'abs', 'pow', 'sqrt', 'floor', 'ceil', 'log'].includes(inner)) return this.builtin({ ...e, name: inner });
      }
      return undefined;
    }
    // ---------- Python
    if (this.py) {
      const arg = (k: number) => this.eval(A[k]);
      switch (name) {
        case 'print': {
          const sep = e.kwargs?.sep ? this.strOf(this.eval(e.kwargs.sep)) ?? ' ' : ' ';
          const end = e.kwargs?.end ? this.strOf(this.eval(e.kwargs.end)) ?? '\n' : '\n';
          this.writeOut(A.map((a) => this.outText(this.eval(a))).join(sep) + end);
          return { t: 'void' };
        }
        case 'input': {
          if (A[0]) this.writeOut(this.strOf(arg(0)) ?? this.outText(arg(0)));
          const target = this.currentTarget ?? 'input()';
          const line = this.readLine(target);
          const v = this.makeString(line);
          this.recordInput(v, target);
          return v;
        }
        case 'len': {
          const v = arg(0);
          const s = this.strOf(v);
          if (s !== null) return { t: 'int', v: s.length };
          if (v.t !== 'obj') this.fail({ category: 'runtime', title: `TypeError: object of type '${this.typeName(T('dyn'), v)}' has no len()`, line: e.loc.line, hint: 'len() works on lists and strings.' });
          return { t: 'int', v: v.o.items.length };
        }
        case 'int':
        case 'float':
        case 'str':
        case 'bool':
          if (!A[0]) return name === 'str' ? this.makeString('') : { t: name === 'float' ? 'double' : name === 'bool' ? 'bool' : 'int', v: 0 };
          return this.pyConvert(name, arg(0), A[0]);
        case 'abs':
          return this.builtin({ ...e, name: 'abs' } as Expr & { kind: 'Call' });
        case 'min':
        case 'max': {
          const vals = A.length === 1 ? this.iterValues(arg(0), A[0]) : A.map((a) => this.eval(a));
          if (!vals.length) this.fail({ category: 'runtime', title: `ValueError: ${name}() arg is an empty sequence`, line: e.loc.line });
          let best = vals[0];
          for (const v of vals.slice(1)) {
            const sv = this.strOf(v), sb = this.strOf(best);
            const less = sv !== null && sb !== null ? sv < sb : this.num(v, e) < this.num(best, e);
            const greater = sv !== null && sb !== null ? sv > sb : this.num(v, e) > this.num(best, e);
            if (name === 'min' ? less : greater) best = v;
          }
          return best;
        }
        case 'sum': {
          const vals = this.iterValues(arg(0), A[0]);
          let t: NumT = 'int';
          let total = 0;
          for (const v of vals) {
            if (v.t === 'double') t = 'double';
            total += this.num(v, A[0]);
          }
          return { t, v: total };
        }
        case 'sorted': {
          const items = this.iterValues(arg(0), A[0]);
          const o = this.newObj('vector', T('dyn'), items);
          const rev = e.kwargs?.reverse ? this.truthy(this.eval(e.kwargs.reverse), e.kwargs.reverse) : false;
          const savedRec = this.recording;
          this.recording = false;
          this.sortObj(o, 0, o.items.length, rev, e.loc.line);
          this.recording = savedRec;
          return { t: 'obj', o };
        }
        case 'list':
          return { t: 'obj', o: this.newObj('vector', T('dyn'), A[0] ? this.iterValues(arg(0), A[0]) : []) };
        case 'range': {
          const nums = A.map((a) => this.num(this.eval(a), a));
          const [a, b, st] = nums.length === 1 ? [0, nums[0], 1] : [nums[0], nums[1], nums[2] ?? 1];
          if (st === 0) this.fail({ category: 'runtime', title: 'ValueError: range() step must not be zero', line: e.loc.line });
          const items: Val[] = [];
          for (let x = a; st > 0 ? x < b : x > b; x += st) {
            items.push({ t: 'int', v: x });
            if (items.length > 1_000_000) break;
          }
          return { t: 'obj', o: this.newObj('vector', T('dyn'), items) };
        }
        case 'map': {
          const f = A[0];
          if (f.kind !== 'Ident') this.fail({ category: 'unsupported', title: 'map() supports only int, float or str as the function', line: e.loc.line });
          return { t: 'obj', o: this.newObj('vector', T('dyn'), this.iterValues(arg(1), A[1]).map((v) => this.pyConvert(f.name, v, A[1]))) };
        }
        case 'ord': {
          const s = this.strOf(arg(0)) ?? '';
          if (s.length !== 1) this.fail({ category: 'runtime', title: `TypeError: ord() expected a character, but string of length ${s.length} found`, line: e.loc.line });
          return { t: 'int', v: s.charCodeAt(0) };
        }
        case 'chr':
          return this.makeString(String.fromCharCode(this.num(arg(0), A[0])));
        case 'round': {
          const x = this.num(arg(0), A[0]);
          if (A[1]) {
            const d = this.num(arg(1), A[1]);
            return { t: 'double', v: Math.round(x * 10 ** d) / 10 ** d };
          }
          return { t: 'int', v: Math.round(x) };
        }
        case 'pow':
          return { t: 'double', v: Math.pow(this.num(arg(0), A[0]), this.num(arg(1), A[1])) };
        case '__format': {
          const spec = this.strOf(arg(1)) ?? '';
          const v = arg(0);
          const m = /^([<>^]?)(\d*)(?:\.(\d+))?([dfs%]?)$/.exec(spec);
          if (!m) return this.makeString(this.outText(v));
          let out = m[4] === 'f' || (m[3] && isNum(v)) ? this.num(v, A[0]).toFixed(Number(m[3] ?? 6)) : this.strOf(v) ?? this.outText(v);
          if (m[2]) out = m[1] === '<' || (!m[1] && !isNum(v)) ? out.padEnd(Number(m[2])) : out.padStart(Number(m[2]));
          return this.makeString(out);
        }
        case 'enumerate':
        case 'zip':
        case 'dict':
        case 'set':
        case 'tuple':
          this.fail({ category: 'unsupported', title: `${name}() is not supported by the visualizer yet`, line: e.loc.line, hint: name === 'enumerate' ? 'Use for i in range(len(a)): and read a[i].' : 'Use lists and indexes instead.' });
      }
      return undefined;
    }
    return undefined;
  }

  /** methods with Java / Python names, and Scanner. Returns undefined to fall back to the C++ methods. */
  private langMethod(e: Expr & { kind: 'Method' }, base: Val, name: string): Val | undefined {
    const A = e.args;
    const arg = (k: number) => this.eval(A[k]);
    const m = e.name;
    if (m === '__length') {
      if (base.t !== 'obj') this.fail({ category: 'compile', title: `\`${name}\` has no length`, line: e.loc.line });
      if (base.o.kind === 'string') this.fail({ category: 'compile', title: 'For a String, length is a method: s.length()', line: e.loc.line, hint: 'Arrays use arr.length (no parentheses); Strings use s.length().' });
      return { t: 'int', v: base.o.items.length };
    }
    // ---------- Scanner
    if (base.t === 'stream' && base.s === 'cin') {
      const target = this.currentTarget ?? `${name}.${m}()`;
      let v: Val;
      switch (m) {
        case 'nextInt':
          v = { t: 'int', v: this.readNumberToken(target, 'int') };
          break;
        case 'nextLong':
          v = { t: 'll', v: this.readNumberToken(target, 'int') };
          break;
        case 'nextDouble':
          v = { t: 'double', v: this.readNumberToken(target, 'double') };
          break;
        case 'next': {
          const tok = this.readToken();
          if (tok === null) this.noInput(target);
          v = this.makeString(tok);
          break;
        }
        case 'nextLine':
          v = this.makeString(this.readLine(target));
          break;
        case 'nextBoolean': {
          const tok = this.readToken();
          if (tok === null) this.noInput(target);
          v = { t: 'bool', v: tok.toLowerCase() === 'true' ? 1 : 0 };
          break;
        }
        case 'hasNext':
        case 'hasNextInt':
        case 'hasNextLine': {
          let p = this.inputPos;
          while (p < this.input.length && /\s/.test(this.input[p])) p++;
          if (p >= this.input.length && this.interactive) throw new NeedInputSig(target);
          return { t: 'bool', v: p < this.input.length ? 1 : 0 };
        }
        case 'close':
          return { t: 'void' };
        default:
          this.fail({ category: 'compile', title: `Scanner has no method ${m}()`, line: e.loc.line, hint: 'Use nextInt(), nextLong(), nextDouble(), next() or nextLine().' });
      }
      this.recordInput(v, target);
      return v;
    }
    if (base.t !== 'obj') return undefined;
    const o = base.o;
    const k = o.kind;
    const changed = (op: string, value?: Val) => {
      o.version++;
      this.ev({ type: 'container', obj: o.id, op, value: value ? this.fmt(value) : undefined });
    };
    const idx = (k2: number, allowEnd = false) => {
      let i = this.num(arg(k2), A[k2]);
      if (this.py && i < 0) i += o.items.length;
      if (i < 0 || i > o.items.length || (!allowEnd && i === o.items.length)) {
        this.oobError({ kind: 'Index', obj: e.obj, index: A[k2], loc: e.loc }, o, i, false);
      }
      return i;
    };
    const emptyErr = (what: string): never =>
      this.fail({
        category: 'runtime',
        title: this.py ? `IndexError: ${what} from empty list` : `${what} on an empty ${k === 'queue' ? 'queue' : k === 'stack' ? 'stack' : 'list'}`,
        line: e.loc.line,
        doing: `${name} has no elements left, so there is nothing to ${what}.`,
        should: `Check that ${name} is not empty first.`,
        hint: this.py ? `Guard it: if ${name}: ...  or  while ${name}: ...` : `Guard it: if (!${name}.isEmpty()) { ... }`,
      });
    if (this.java) {
      switch (m) {
        case 'length':
          if (k === 'string') return { t: 'int', v: o.items.length };
          if (k === 'array') this.fail({ category: 'compile', title: 'For arrays, length is a field: arr.length (no parentheses)', line: e.loc.line });
          break;
        case 'charAt': {
          const i = this.num(arg(0), A[0]);
          if (i < 0 || i >= o.items.length) {
            this.fail({ category: 'out-of-bounds', title: `StringIndexOutOfBoundsException: index ${i}, length ${o.items.length}`, line: e.loc.line, doing: `${name}.charAt(${i}) asks for a character that does not exist.`, should: `Valid indices are 0 to ${o.items.length - 1}.`, hint: 'Check the loop bound: i < s.length().' });
          }
          this.ev({ type: 'read', obj: o.id, idx: i });
          this.lastIndexed = { o, i };
          return o.items[i];
        }
        case 'get': {
          const i = idx(0);
          this.ev({ type: 'read', obj: o.id, idx: i });
          this.lastIndexed = { o, i };
          return o.items[i];
        }
        case 'set': {
          const i = idx(0);
          const v = arg(1);
          const old = o.items[i];
          this.write({ kind: 'elem', o, i }, v, o.elem, A[1], `${name}[${i}]`);
          this.notes.push(`${name}.set(${i}, ${this.fmt(v)}) (was ${this.fmt(old)})`);
          return old;
        }
        case 'add':
        case 'offer':
        case 'push':
        case 'addLast': {
          if (A.length === 2) {
            const i = idx(0, true);
            const v = this.coerce(arg(1), o.elem, A[1]);
            o.items.splice(i, 0, v);
            changed('insert', v);
            this.notes.push(`${name}.add(${i}, ${this.fmt(v)}) → ${this.fmt(base)}`);
            return { t: 'bool', v: 1 };
          }
          const v = this.coerce(arg(0), o.elem, A[0]);
          o.items.push(v);
          changed('push', v);
          this.notes.push(`${name}.${m}(${this.fmt(v)}) → ${name} is now ${this.fmt(base)}`);
          return m === 'push' ? v : { t: 'bool', v: 1 };
        }
        case 'pop':
        case 'poll':
        case 'remove':
        case 'pollFirst': {
          if (m === 'remove' && A.length === 1 && k === 'vector') {
            const i = idx(0);
            const [v] = o.items.splice(i, 1);
            changed('erase', v);
            this.notes.push(`${name}.remove(${i}) removed ${this.fmt(v)}`);
            return v;
          }
          if (!o.items.length) {
            if (m === 'poll') this.fail({ category: 'runtime', title: `${name}.poll() returned null — the queue is empty`, line: e.loc.line, hint: `Check !${name}.isEmpty() before polling.` });
            emptyErr(m === 'pop' ? 'pop' : 'remove');
          }
          const v = k === 'stack' ? o.items.pop()! : o.items.shift()!;
          changed('pop', v);
          this.notes.push(`${name}.${m}() removed ${this.fmt(v)}`);
          return v;
        }
        case 'peek':
        case 'peekFirst':
        case 'element':
          if (!o.items.length) emptyErr('peek');
          return k === 'stack' ? o.items[o.items.length - 1] : o.items[0];
        case 'isEmpty':
          return { t: 'bool', v: o.items.length === 0 ? 1 : 0 };
        case 'size':
          return { t: 'int', v: o.items.length };
        case 'contains': {
          const v = arg(0);
          const s = this.strOf(base);
          if (s !== null) return { t: 'bool', v: s.includes(this.strOf(v) ?? String.fromCharCode((v as { v: number }).v)) ? 1 : 0 };
          return { t: 'bool', v: o.items.some((x) => this.equalVals(x, v)) ? 1 : 0 };
        }
        case 'indexOf': {
          const v = arg(0);
          const s = this.strOf(base);
          if (s !== null) return { t: 'int', v: s.indexOf(this.strOf(v) ?? String.fromCharCode((v as { v: number }).v)) };
          return { t: 'int', v: o.items.findIndex((x) => this.equalVals(x, v)) };
        }
        case 'equals':
        case 'equalsIgnoreCase': {
          const a = this.strOf(base) ?? '', b = this.strOf(arg(0)) ?? '';
          return { t: 'bool', v: (m === 'equals' ? a === b : a.toLowerCase() === b.toLowerCase()) ? 1 : 0 };
        }
        case 'compareTo': {
          const a = this.strOf(base) ?? '', b = this.strOf(arg(0)) ?? '';
          return { t: 'int', v: a < b ? -1 : a > b ? 1 : 0 };
        }
        case 'substring': {
          const s = this.strOf(base) ?? '';
          const a = this.num(arg(0), A[0]);
          const b = A[1] ? this.num(arg(1), A[1]) : s.length;
          if (a < 0 || b > s.length || a > b) this.fail({ category: 'out-of-bounds', title: `StringIndexOutOfBoundsException: substring(${a}, ${b}) on length ${s.length}`, line: e.loc.line });
          return this.makeString(s.slice(a, b));
        }
        case 'toUpperCase':
        case 'toLowerCase':
          return this.makeString(m === 'toUpperCase' ? (this.strOf(base) ?? '').toUpperCase() : (this.strOf(base) ?? '').toLowerCase());
        case 'trim':
          return this.makeString((this.strOf(base) ?? '').trim());
        case 'toCharArray':
          return { t: 'obj', o: this.newObj('array', T('char'), o.items.map((c) => c)) };
        case 'clear':
          o.items = [];
          changed('clear');
          return { t: 'void' };
      }
      return undefined;
    }
    if (this.py && m === '__slice') {
      const len = o.items.length;
      const opt = (k: number) => {
        const v = arg(k);
        return v.t === 'void' ? null : this.num(v, A[k]);
      };
      const step = opt(2) ?? 1;
      if (step === 0) this.fail({ category: 'runtime', title: 'ValueError: slice step cannot be zero', line: e.loc.line });
      const norm = (x: number | null, def: number) => (x === null ? def : x < 0 ? Math.max(step < 0 ? -1 : 0, x + len) : Math.min(x, step < 0 ? len - 1 : len));
      const a = norm(opt(0), step > 0 ? 0 : len - 1);
      const b = norm(opt(1), step > 0 ? len : -1);
      const items: Val[] = [];
      for (let i = a; step > 0 ? i < b : i > b; i += step) items.push(o.items[i]);
      if (k === 'string') return this.makeString(items.map((c) => String.fromCharCode((c as { v: number }).v)).join(''));
      return { t: 'obj', o: this.newObj('vector', o.elem, items) };
    }
    if (this.py) {
      const s = this.strOf(base);
      if (s !== null) {
        switch (m) {
          case 'split': {
            const sep = A[0] ? this.strOf(arg(0)) ?? ' ' : null;
            const parts = sep === null ? s.trim().split(/\s+/).filter((x) => x.length) : s.split(sep);
            return { t: 'obj', o: this.newObj('vector', T('dyn'), parts.map((p) => this.makeString(p))) };
          }
          case 'strip':
            return this.makeString(s.trim());
          case 'lower':
            return this.makeString(s.toLowerCase());
          case 'upper':
            return this.makeString(s.toUpperCase());
          case 'isdigit':
            return { t: 'bool', v: /^\d+$/.test(s) ? 1 : 0 };
          case 'isalpha':
            return { t: 'bool', v: /^[A-Za-z]+$/.test(s) ? 1 : 0 };
          case 'find':
            return { t: 'int', v: s.indexOf(this.strOf(arg(0)) ?? '') };
          case 'count':
            return { t: 'int', v: s.split(this.strOf(arg(0)) ?? '').length - 1 };
          case 'replace':
            return this.makeString(s.split(this.strOf(arg(0)) ?? '').join(this.strOf(arg(1)) ?? ''));
          case 'startswith':
            return { t: 'bool', v: s.startsWith(this.strOf(arg(0)) ?? '') ? 1 : 0 };
          case 'endswith':
            return { t: 'bool', v: s.endsWith(this.strOf(arg(0)) ?? '') ? 1 : 0 };
          case 'join': {
            const items = this.iterValues(arg(0), A[0]);
            const strs = items.map((x) => {
              const xs = this.strOf(x);
              if (xs === null) {
                this.fail({
                  category: 'runtime',
                  title: `TypeError: sequence item: expected str instance, ${this.typeName(T('dyn'), x)} found`,
                  line: e.loc.line,
                  doing: 'join() only joins text, but the list contains numbers.',
                  hint: `Convert them first: "${s}".join(map(str, ${this.text(A[0])}))`,
                });
              }
              return xs;
            });
            return this.makeString(strs.join(s));
          }
        }
        this.fail({ category: 'unsupported', title: `str.${m}() is not supported by the visualizer yet`, line: e.loc.line });
      }
      switch (m) {
        case 'append': {
          const v = arg(0);
          const val = v.t === 'str' ? this.makeString(v.v) : v;
          o.items.push(val);
          changed('push', val);
          this.notes.push(`${name}.append(${this.fmt(val)}) → ${name} is now ${this.fmt(base)}`);
          return { t: 'void' };
        }
        case 'pop': {
          if (!o.items.length) emptyErr('pop');
          const i = A[0] ? idx(0) : o.items.length - 1;
          const [v] = o.items.splice(i, 1);
          changed('pop', v);
          this.notes.push(`${name}.pop(${A[0] ? i : ''}) removed ${this.fmt(v)}`);
          return v;
        }
        case 'insert': {
          let i = this.num(arg(0), A[0]);
          if (i < 0) i = Math.max(0, i + o.items.length);
          i = Math.min(i, o.items.length);
          const v = arg(1);
          o.items.splice(i, 0, v);
          changed('insert', v);
          this.notes.push(`${name}.insert(${i}, ${this.fmt(v)}) → ${this.fmt(base)}`);
          return { t: 'void' };
        }
        case 'remove': {
          const v = arg(0);
          const i = o.items.findIndex((x) => this.equalVals(x, v));
          if (i < 0) this.fail({ category: 'runtime', title: `ValueError: list.remove(x): ${this.fmt(v)} not in list`, line: e.loc.line });
          o.items.splice(i, 1);
          changed('erase', v);
          this.notes.push(`${name}.remove(${this.fmt(v)}) → ${this.fmt(base)}`);
          return { t: 'void' };
        }
        case 'index': {
          const v = arg(0);
          const i = o.items.findIndex((x) => this.equalVals(x, v));
          if (i < 0) this.fail({ category: 'runtime', title: `ValueError: ${this.fmt(v)} is not in list`, line: e.loc.line });
          return { t: 'int', v: i };
        }
        case 'count': {
          const v = arg(0);
          return { t: 'int', v: o.items.filter((x) => this.equalVals(x, v)).length };
        }
        case 'sort': {
          const rev = e.kwargs?.reverse ? this.truthy(this.eval(e.kwargs.reverse), e.kwargs.reverse) : false;
          this.sortObj(o, 0, o.items.length, rev, e.loc.line);
          this.notes.push(`${name}.sort() → ${this.fmt(base)}`);
          return { t: 'void' };
        }
        case 'reverse':
          o.items.reverse();
          changed('reverse');
          return { t: 'void' };
        case 'extend':
          for (const v of this.iterValues(arg(0), A[0])) o.items.push(v);
          changed('extend');
          return { t: 'void' };
        case 'copy':
          return { t: 'obj', o: this.newObj('vector', T('dyn'), [...o.items]) };
        case 'clear':
          o.items = [];
          changed('clear');
          return { t: 'void' };
      }
      this.fail({ category: 'unsupported', title: `list.${m}() is not supported by the visualizer yet`, line: e.loc.line });
    }
    return undefined;
  }
  private currentTarget?: string;

  private evalMethod(e: Expr & { kind: 'Method' }): Val {
    const raw = this.eval(e.obj);
    const base = raw.t === 'str' ? this.makeString(raw.v) : raw;
    const name = this.text(e.obj);
    const special = this.langMethod(e, base, name);
    if (special) return special;
    if (base.t !== 'obj') {
      this.fail({
        category: 'compile',
        title: `\`${name}\` is a ${base.t === 'undef' ? 'variable without a value' : base.t} and has no method .${e.name}()`,
        line: e.loc.line,
        hint: 'Methods like .size() and .push_back() exist only on vectors, strings, stacks and queues.',
      });
    }
    const o = base.o;
    const k = o.kind;
    const bad = (hint?: string): never =>
      this.fail({ category: 'compile', title: `${k === 'array' ? 'A C-style array' : `A ${k}`} has no method .${e.name}()`, line: e.loc.line, hint });
    const arg = (i: number) => this.eval(e.args[i]);
    const empty = (what: string) => {
      if (o.items.length === 0) {
        this.fail({
          category: 'runtime',
          title: `${name}.${e.name}() called on an empty ${k}`,
          line: e.loc.line,
          doing: `${name} has no elements, so there is nothing to ${what}.`,
          should: `Check ${name}.empty() before calling .${e.name}().`,
          hint: `Wrap it: if (!${name}.empty()) { ... } or make your loop condition check !${name}.empty().`,
        });
      }
    };
    const changed = (op: string, value?: Val) => {
      o.version++;
      this.ev({ type: 'container', obj: o.id, op, value: value ? this.fmt(value) : undefined });
    };
    if (k === 'array') {
      bad(e.name === 'size' || e.name === 'length' ? 'C arrays do not know their size. Keep the size in a variable n, or use sizeof(arr) / sizeof(arr[0]), or switch to vector<int>.' : undefined);
    }
    switch (e.name) {
      case 'size':
      case 'length':
        if (e.name === 'length' && k !== 'string') bad(`Use ${name}.size() for a ${k}.`);
        return { t: 'int', v: o.items.length };
      case 'empty':
        return { t: 'bool', v: o.items.length === 0 ? 1 : 0 };
      case 'push_back':
      case 'push':
      case 'emplace_back': {
        if (e.name === 'push' && (k === 'vector' || k === 'string')) bad(`Use ${name}.push_back(x) for a ${k}.`);
        if (e.name !== 'push' && (k === 'stack' || k === 'queue')) bad(`Use ${name}.push(x) for a ${k}.`);
        const v = this.coerce(arg(0), o.elem, e.args[0]);
        o.items.push(v);
        changed('push', v);
        this.notes.push(`${name}.${e.name}(${this.fmt(v)}) → ${name} is now ${this.fmt(base)}`);
        return { t: 'void' };
      }
      case 'pop_back':
      case 'pop': {
        if (e.name === 'pop' && (k === 'vector' || k === 'string')) bad(`Use ${name}.pop_back() for a ${k}.`);
        if (e.name === 'pop_back' && (k === 'stack' || k === 'queue')) bad(`Use ${name}.pop() for a ${k}.`);
        empty('remove');
        const v = k === 'queue' ? o.items.shift()! : o.items.pop()!;
        changed('pop', v);
        this.notes.push(`${name}.${e.name}() removed ${this.fmt(v)}`);
        return { t: 'void' };
      }
      case 'top':
        if (k !== 'stack') bad(k === 'queue' ? 'A queue uses .front() to look at the next element.' : `Use ${name}.back() for a ${k}.`);
        empty('look at');
        return o.items[o.items.length - 1];
      case 'front':
        if (k === 'stack') bad('A stack uses .top().');
        empty('look at');
        return o.items[0];
      case 'back':
        if (k === 'stack') bad('A stack uses .top().');
        empty('look at');
        return o.items[o.items.length - 1];
      case 'clear':
        o.items = [];
        changed('clear');
        this.notes.push(`${name}.clear() → now empty`);
        return { t: 'void' };
      case 'begin':
        return { t: 'iter', o, i: 0 };
      case 'end':
        return { t: 'iter', o, i: o.items.length };
      case 'at': {
        const i = this.num(arg(0), e.args[0]);
        if (i < 0 || i >= o.items.length) this.oobError({ kind: 'Index', obj: e.obj, index: e.args[0], loc: e.loc }, o, i, false);
        this.ev({ type: 'read', obj: o.id, idx: i });
        return o.items[i];
      }
      case 'resize': {
        const n = this.num(arg(0), e.args[0]);
        const fill = e.args[1] ? this.coerce(arg(1), o.elem, e.args[1]) : this.defaultVal(o.elem, true);
        while (o.items.length > n) o.items.pop();
        while (o.items.length < n) o.items.push(this.clone(fill));
        changed('resize');
        this.notes.push(`${name}.resize(${n})`);
        return { t: 'void' };
      }
      case 'insert':
      case 'erase': {
        if (k !== 'vector' && k !== 'string') bad();
        const pos = arg(0);
        if (pos.t !== 'iter') this.fail({ category: 'compile', title: `${name}.${e.name}() needs a position like ${name}.begin() + i`, line: e.loc.line });
        const i = pos.i;
        if (i < 0 || i > o.items.length || (e.name === 'erase' && i === o.items.length)) {
          this.fail({ category: 'out-of-bounds', title: `${e.name} position ${i} is outside ${name} (size ${o.items.length})`, line: e.loc.line });
        }
        if (e.name === 'insert') {
          const v = this.coerce(arg(1), o.elem, e.args[1]);
          o.items.splice(i, 0, v);
          changed('insert', v);
          this.notes.push(`inserted ${this.fmt(v)} at index ${i} → ${this.fmt(base)}`);
        } else {
          const [v] = o.items.splice(i, 1);
          changed('erase', v);
          this.notes.push(`erased ${this.fmt(v)} at index ${i} → ${this.fmt(base)}`);
        }
        return { t: 'void' };
      }
      case 'substr': {
        if (k !== 'string') bad();
        const s = this.strOf(base)!;
        const p = this.num(arg(0), e.args[0]);
        if (p > s.length) this.fail({ category: 'out-of-bounds', title: `substr start ${p} is past the end of the string (length ${s.length})`, line: e.loc.line });
        const len = e.args[1] ? this.num(arg(1), e.args[1]) : s.length;
        return this.makeString(s.substr(p, len));
      }
      case 'find': {
        if (k !== 'string') bad();
        const s = this.strOf(base)!;
        const q = arg(0);
        const needle = q.t === 'char' ? String.fromCharCode(q.v) : this.strOf(q) ?? '';
        return { t: 'int', v: s.indexOf(needle) };
      }
      case 'append': {
        const s = this.strOf(arg(0)) ?? '';
        for (const c of s) o.items.push({ t: 'char', v: c.charCodeAt(0) });
        changed('append');
        return { t: 'void' };
      }
    }
    return bad();
  }
}

/** used by compound assignment to feed an already-read value back into evalBinary */
const origEval = Interpreter.prototype.eval;
Interpreter.prototype.eval = function (this: Interpreter, e: Expr): Val {
  if ((e as unknown as { kind: string }).kind === '__val') return (e as unknown as { v: Val }).v;
  return origEval.call(this, e);
};

export function frameVarsToMap(vars: SVar[]): Map<string, SVar> {
  return new Map(vars.map((v) => [v.name, v]));
}
