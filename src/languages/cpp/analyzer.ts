/*
 * WHAT THIS FILE DOES
 *   Checks the program before it runs and explains mistakes in plain English.
 *
 * HOW IT WORKS
 *   It walks the AST while keeping track of which variables exist in each scope.
 *   - Errors (the program does not start): using a name that was never declared
 *     (with a "did you mean ...?" suggestion), calling an unknown function, the wrong
 *     number of arguments, methods that a type does not have, comparing a char with
 *     "text", assigning to a const, a missing main, C++-only code in a C program.
 *   - Warnings (the program still runs): '=' inside a condition, a stray ';' after
 *     if/for/while, loops whose update goes the wrong way, a swap that loses a value,
 *     a swap function that receives copies, a function that never returns.
 *   Python is skipped here: its mistakes are reported while it runs.
 */
import type { Diagnostic } from '../../engine/types';
import type { Expr, FuncDecl, Program, Stmt, TypeSpec } from './ast';

const CPP_FUNCS: Record<string, number | [number, number]> = {
  swap: 2, min: [1, 2], max: [1, 2], abs: 1, fabs: 1, llabs: 1, pow: 2, sqrt: 1, floor: 1, ceil: 1, log: 1, log2: 1,
  setprecision: 1, to_string: 1, stoi: 1, stoll: 1, sort: [2, 3], reverse: 2, fill: 3, memset: 3, getline: 2,
  isalpha: 1, isdigit: 1, isupper: 1, islower: 1, isalnum: 1, isspace: 1, tolower: 1, toupper: 1,
};
const CPP_VARS = new Set(['cout', 'cin', 'cerr', 'endl', 'fixed', 'INT_MAX', 'INT_MIN', 'LLONG_MAX', 'LLONG_MIN']);

const C_FUNCS: Record<string, number | [number, number]> = { printf: [1, 20], scanf: [1, 20], puts: 1, strlen: 1 };
const JAVA_METHODS: Record<string, string[]> = {
  vector: ['add', 'get', 'set', 'size', 'isEmpty', 'remove', 'contains', 'indexOf', 'clear'],
  string: ['length', 'charAt', 'substring', 'equals', 'equalsIgnoreCase', 'compareTo', 'indexOf', 'contains', 'toUpperCase', 'toLowerCase', 'trim', 'toCharArray', 'isEmpty'],
  stack: ['push', 'pop', 'peek', 'isEmpty', 'size', 'clear', 'contains'],
  queue: ['add', 'offer', 'poll', 'remove', 'peek', 'element', 'isEmpty', 'size', 'clear', 'addLast', 'pollFirst', 'peekFirst', 'contains'],
  scanner: ['nextInt', 'nextLong', 'nextDouble', 'next', 'nextLine', 'nextBoolean', 'hasNext', 'hasNextInt', 'hasNextLine', 'close'],
};

const METHODS: Record<string, string[]> = {
  vector: ['size', 'empty', 'push_back', 'emplace_back', 'pop_back', 'front', 'back', 'clear', 'begin', 'end', 'at', 'resize', 'insert', 'erase'],
  string: ['size', 'length', 'empty', 'push_back', 'pop_back', 'front', 'back', 'clear', 'begin', 'end', 'at', 'substr', 'find', 'append', 'insert', 'erase'],
  stack: ['push', 'pop', 'top', 'empty', 'size'],
  queue: ['push', 'pop', 'front', 'back', 'empty', 'size'],
};

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export function analyze(prog: Program): Diagnostic[] {
  const diags: Diagnostic[] = [];
  const lang = prog.lang ?? 'cpp';
  // Python is dynamically typed: its errors are reported while the program runs.
  if (lang === 'python') return diags;
  const java = lang === 'java';
  const isC = lang === 'c';
  const BUILTIN_FUNCS: Record<string, number | [number, number]> = java ? {} : isC ? { ...C_FUNCS, abs: 1, pow: 2, sqrt: 1, floor: 1, ceil: 1, fabs: 1, isalpha: 1, isdigit: 1, isupper: 1, islower: 1, tolower: 1, toupper: 1, isspace: 1, isalnum: 1, memset: 3 } : { ...CPP_FUNCS, ...C_FUNCS };
  const BUILTIN_VARS = new Set(isC ? ['INT_MAX', 'INT_MIN', 'LLONG_MAX', 'LLONG_MIN'] : java ? [] : CPP_VARS);
  const METHODS_ = java ? JAVA_METHODS : METHODS;
  const src = prog.src;
  const text = (n: { loc: { start: number; end: number } }) => src.slice(n.loc.start, n.loc.end).replace(/\s+/g, ' ');
  const funcs = new Map<string, FuncDecl>();
  for (const f of prog.funcs) {
    if (funcs.has(f.name)) {
      diags.push({ severity: 'error', category: 'compile', title: `Function ${f.name}() is defined twice`, line: f.loc.line, hint: 'Overloading is not supported by the visualizer. Rename one of them.' });
    }
    funcs.set(f.name, f);
  }
  const main = funcs.get('main');
  if (!main) {
    diags.push({
      severity: 'error',
      category: 'compile',
      title: 'No main() function',
      line: 1,
      doing: 'The program has no main() function, so there is nothing to run.',
      should: java ? 'A Java program starts in public static void main(String[] args) inside the class.' : `Every ${isC ? 'C' : 'C++'} program starts executing in int main() { ... }.`,
      hint: java ? 'Add inside the class:\npublic static void main(String[] args) {\n    // your code\n}' : 'Add:\nint main() {\n    // your code\n    return 0;\n}',
    });
  }

  type Scope = Map<string, TypeSpec>;
  const scopes: Scope[] = [new Map()];
  const allNames = () => [...new Set([...scopes.flatMap((s) => [...s.keys()]), ...funcs.keys()])];
  const find = (n: string): TypeSpec | undefined => {
    for (let i = scopes.length - 1; i >= 0; i--) {
      const t = scopes[i].get(n);
      if (t) return t;
    }
  };
  const err = (d: Omit<Diagnostic, 'severity'>) => diags.push({ severity: 'error', ...d });
  const warn = (d: Omit<Diagnostic, 'severity'>) => diags.push({ severity: 'warning', ...d });

  const suggest = (name: string, pool: string[]): string | undefined => {
    let best: string | undefined;
    let bd = 3;
    for (const c of pool) {
      const d = lev(name.toLowerCase(), c.toLowerCase());
      if (d < bd && d <= Math.max(1, Math.floor(name.length / 3))) {
        bd = d;
        best = c;
      }
    }
    return best;
  };

  const exprType = (e: Expr): TypeSpec | undefined => {
    if (e.kind === 'Ident') return find(e.name);
    if (e.kind === 'Index') {
      const t = exprType(e.obj);
      if (t && (t.name === 'array' || t.name === 'vector') && t.args) return t.args[0];
      if (t && t.name === 'string') return { name: 'char' };
    }
    if (e.kind === 'Str') return { name: 'string' };
  };

  const checkExpr = (e: Expr | undefined): void => {
    if (!e) return;
    switch (e.kind) {
      case 'Ident':
        if (!find(e.name) && !BUILTIN_VARS.has(e.name) && !(java && e.name.includes('.'))) {
          if (funcs.has(e.name)) {
            err({ category: 'compile', title: `${e.name} is a function — call it with parentheses`, line: e.loc.line, col: e.loc.col, endCol: e.loc.endCol, hint: `Write ${e.name}(...) with its arguments.` });
            return;
          }
          const s = suggest(e.name, [...allNames(), ...BUILTIN_VARS]);
          err({
            category: 'compile',
            title: `'${e.name}' was not declared in this scope`,
            line: e.loc.line,
            col: e.loc.col,
            endCol: e.loc.endCol,
            doing: `The code uses a variable named '${e.name}', but no variable with that name exists here.`,
            should: 'A variable must be declared (e.g. int x = 0;) before it is used, and it is only visible inside the { } block where it was declared.',
            hint: s ? `Did you mean '${s}'? (names are case-sensitive)` : `Declare it first, e.g. int ${e.name} = 0; — or check that it was not declared inside a different block or loop.`,
          });
        }
        return;
      case 'Binary':
        checkExpr(e.l);
        checkExpr(e.r);
        if ((e.op === '==' || e.op === '!=') && ((e.l.kind === 'Str' && exprType(e.r)?.name === 'char') || (e.r.kind === 'Str' && exprType(e.l)?.name === 'char'))) {
          err({ category: 'compile', title: 'Comparing a char with a string literal', line: e.loc.line, doing: `\`${text(e)}\` compares a single character with "text" in double quotes.`, hint: "Use single quotes for one character: 'a'." });
        }
        return;
      case 'Assign':
        checkExpr(e.target);
        checkExpr(e.value);
        if (e.target.kind === 'Ident') {
          const t = find(e.target.name);
          if (t?.isConst) err({ category: 'compile', title: `Cannot change '${e.target.name}' because it is const`, line: e.loc.line });
        }
        return;
      case 'Unary':
      case 'Update':
        checkExpr(e.arg);
        if (e.kind === 'Update' && !['Ident', 'Index'].includes(e.arg.kind)) err({ category: 'compile', title: `${e.op} needs a variable`, line: e.loc.line });
        return;
      case 'Cond':
        checkExpr(e.test);
        checkExpr(e.cons);
        checkExpr(e.alt);
        return;
      case 'Index':
        checkExpr(e.obj);
        checkExpr(e.index);
        {
          const t = exprType(e.obj);
          if (t && !['array', 'vector', 'string', 'auto'].includes(t.name)) {
            err({ category: 'compile', title: `\`${text(e.obj)}\` is not an array — it cannot be indexed with [ ]`, line: e.loc.line, hint: t.name === 'stack' || t.name === 'queue' ? `A ${t.name} only lets you see one end: use .${t.name === 'stack' ? 'top' : 'front'}().` : `\`${text(e.obj)}\` is a single ${t.name} value.` });
          }
        }
        return;
      case 'Call': {
        e.args.forEach(checkExpr);
        const f = funcs.get(e.name);
        if (f) {
          if (f.params.length !== e.args.length) {
            err({
              category: 'compile',
              title: `${e.name}() takes ${f.params.length} argument(s), but ${e.args.length} were given`,
              line: e.loc.line,
              doing: `\`${text(e)}\` passes ${e.args.length} value(s).`,
              should: `${e.name} is defined on line ${f.loc.line} as ${e.name}(${f.params.map((p) => `${p.name}`).join(', ')}).`,
              hint: 'Pass exactly one value for each parameter, in the same order.',
            });
          }
          f.params.forEach((p, i) => {
            if (p.type.ref && e.args[i] && !['Ident', 'Index'].includes(e.args[i].kind)) {
              err({ category: 'compile', title: `Parameter ${p.name} of ${e.name}() is a reference, so the argument must be a variable`, line: e.loc.line, hint: `\`${text(e.args[i])}\` is a temporary value. Store it in a variable first.` });
            }
          });
          return;
        }
        if (java && e.name.includes('.')) {
          e.args.forEach(checkExpr);
          return;
        }
        const b = BUILTIN_FUNCS[e.name];
        if (b === undefined) {
          const s = suggest(e.name, [...funcs.keys(), ...Object.keys(BUILTIN_FUNCS)]);
          err({
            category: 'compile',
            title: `Function '${e.name}' is not defined`,
            line: e.loc.line,
            col: e.nameLoc.col,
            endCol: e.nameLoc.endCol,
            doing: `The code calls ${e.name}(), but no function with that name exists.`,
            hint: s ? `Did you mean ${s}()?` : `Define ${e.name}() above main(), or check the spelling.`,
          });
          return;
        }
        const [lo, hi] = Array.isArray(b) ? b : [b, b];
        if (e.args.length < lo || e.args.length > hi) err({ category: 'compile', title: `${e.name}() expects ${lo === hi ? lo : `${lo}-${hi}`} argument(s), got ${e.args.length}`, line: e.loc.line });
        return;
      }
      case 'Method': {
        checkExpr(e.obj);
        e.args.forEach(checkExpr);
        const t = exprType(e.obj);
        if (!t) return;
        if (java && e.name === '__length') return;
        if (t.name === 'array' && java) {
          err({ category: 'compile', title: `Arrays have no .${e.name}() method`, line: e.loc.line, hint: e.name === 'length' || e.name === 'size' ? 'For arrays, length is a field: arr.length (no parentheses).' : 'Use an ArrayList if you need methods like add/get/size.' });
          return;
        }
        if (t.name === 'array') {
          err({
            category: 'compile',
            title: `C-style array \`${text(e.obj)}\` has no .${e.name}() method`,
            line: e.loc.line,
            doing: `\`${text(e)}\` treats a plain array like a vector.`,
            should: 'Plain arrays (int arr[5]) have no methods. Their size is fixed and must be tracked in a variable.',
            hint: e.name === 'size' || e.name === 'length' ? 'Use a variable n for the size, or sizeof(arr) / sizeof(arr[0]). Or declare it as vector<int> to get .size().' : 'Use vector<int> if you need push_back/size.',
          });
          return;
        }
        const allowed = METHODS_[t.name];
        if (allowed && !allowed.includes(e.name)) {
          const s = suggest(e.name, allowed);
          err({ category: 'compile', title: `${java ? ({ vector: 'ArrayList', string: 'String', stack: 'Stack', queue: 'Queue', scanner: 'Scanner' } as Record<string, string>)[t.name] ?? t.name : t.name} has no method .${e.name}()`, line: e.loc.line, hint: s ? `Did you mean .${s}()?` : `Available: ${allowed.map((m) => '.' + m + '()').join(', ')}` });
        } else if (!allowed && ['int', 'll', 'double', 'char', 'bool'].includes(t.name)) {
          err({ category: 'compile', title: `\`${text(e.obj)}\` is a ${t.name}, which has no methods`, line: e.loc.line });
        }
        return;
      }
      case 'InitList':
        e.items.forEach(checkExpr);
        return;
      case 'Cast':
        checkExpr(e.arg);
        return;
      case 'Construct':
        e.args.forEach(checkExpr);
        return;
      case 'Sizeof':
        checkExpr(e.arg);
        return;
      default:
    }
  };

  const declType = (t: TypeSpec, dims: unknown[]): TypeSpec => (dims.length ? { name: 'array', args: [t] } : t);

  const lintCondition = (test: Expr | undefined, kw: string) => {
    if (!test) return;
    if (test.kind === 'Assign' && test.op === '=') {
      warn({
        category: 'logic',
        title: `Assignment '=' used inside the ${kw} condition`,
        line: test.loc.line,
        col: test.loc.col,
        endCol: test.loc.endCol,
        doing: `\`${text(test)}\` STORES the value into ${text(test.target)} (and the condition is then true whenever that value is non-zero).`,
        should: 'A condition usually compares values with ==.',
        hint: `If you meant to compare, write ${text(test.target)} == ${text(test.value)}.`,
      });
    }
  };

  const lintBody = (body: Stmt, kw: string, line: number) => {
    if (body.kind === 'Empty' && body.loc.line === line) {
      warn({
        category: 'logic',
        title: `Stray ';' right after the ${kw} (…) — the body is empty`,
        line,
        col: body.loc.col,
        endCol: body.loc.endCol,
        doing: `The semicolon ends the ${kw} statement immediately, so the block below it is NOT part of the ${kw}. ${kw === 'if' ? 'It always runs.' : 'The loop repeats an empty statement.'}`,
        should: `There should be no ';' between the ${kw} (…) and its { … } block.`,
        hint: `Remove the ';' at the end of line ${line}.`,
      });
    }
  };

  const assignedVars = (e: Expr | undefined, out = new Set<string>()): Set<string> => {
    if (!e) return out;
    if ((e.kind === 'Update' || e.kind === 'Assign') && (e.kind === 'Update' ? e.arg : e.target).kind === 'Ident') {
      out.add(((e.kind === 'Update' ? e.arg : e.target) as { name: string }).name);
    }
    return out;
  };
  const identsIn = (e: Expr | undefined, out = new Set<string>()): Set<string> => {
    if (!e) return out;
    if (e.kind === 'Ident') out.add(e.name);
    for (const k of ['l', 'r', 'arg', 'obj', 'index', 'test', 'cons', 'alt', 'target', 'value'] as const) {
      const c = (e as Record<string, unknown>)[k] as Expr | undefined;
      if (c && typeof c === 'object' && 'kind' in c) identsIn(c, out);
    }
    if (e.kind === 'Call' || e.kind === 'Method') e.args.forEach((a) => identsIn(a, out));
    return out;
  };

  const checkSwapPattern = (body: Stmt[]) => {
    for (let k = 0; k + 1 < body.length; k++) {
      const a = body[k], b = body[k + 1];
      if (a.kind === 'ExprStmt' && b.kind === 'ExprStmt' && a.expr.kind === 'Assign' && b.expr.kind === 'Assign' && a.expr.op === '=' && b.expr.op === '=') {
        if (text(a.expr.target) === text(b.expr.value) && text(a.expr.value) === text(b.expr.target)) {
          warn({
            category: 'logic',
            title: 'This swap loses a value',
            line: b.loc.line,
            doing: `Line ${a.loc.line} overwrites ${text(a.expr.target)} with ${text(a.expr.value)}. Then line ${b.loc.line} copies it back, so both end up with the same value — the original ${text(a.expr.target)} is gone.`,
            should: 'Swapping needs a temporary variable to remember one of the values.',
            hint: `Save one value first: int temp = ${text(a.expr.target)}; … then use temp. Or use swap(${text(a.expr.target)}, ${text(a.expr.value)}).`,
          });
        }
      }
    }
  };

  const checkStmt = (s: Stmt, fn: FuncDecl | null): void => {
    switch (s.kind) {
      case 'Block':
        scopes.push(new Map());
        checkSwapPattern(s.body);
        s.body.forEach((x) => checkStmt(x, fn));
        scopes.pop();
        return;
      case 'VarDecl':
        for (const d of s.decls) {
          d.dims.forEach((x) => checkExpr(x ?? undefined));
          checkExpr(d.init);
          d.ctorArgs?.forEach(checkExpr);
          const cur = scopes[scopes.length - 1];
          if (cur.has(d.name)) {
            err({ category: 'compile', title: `'${d.name}' is declared twice in the same block`, line: d.loc.line, hint: `Remove the type to reuse the existing variable: ${d.name} = ...;` });
          }
          if (funcs.has(d.name)) warn({ category: 'style', title: `Variable '${d.name}' has the same name as a function`, line: d.loc.line });
          cur.set(d.name, declType(s.type, d.dims));
          if (d.init && d.init.kind === 'InitList' && d.dims.length === 0 && s.type.name !== 'vector' && s.type.name !== 'array' && d.init.items.length > 1) {
            err({ category: 'compile', title: `${d.name} is a single ${s.type.name}, but it is given a list of values`, line: d.loc.line, hint: `To make an array write ${s.type.name} ${d.name}[] = {...};` });
          }
        }
        return;
      case 'ExprStmt':
        checkExpr(s.expr);
        if (s.expr.kind === 'Binary' && s.expr.op === '==') {
          warn({ category: 'logic', title: "'==' compares but does not change anything", line: s.loc.line, doing: `\`${text(s.expr)}\` only checks equality and throws the result away.`, hint: `To assign, use a single '=': ${text(s.expr.l)} = ${text(s.expr.r)};` });
        }
        if (s.expr.kind === 'Binary' && ['<', '>', '<=', '>='].includes(s.expr.op)) {
          warn({ category: 'logic', title: 'This comparison has no effect', line: s.loc.line, hint: 'A comparison on its own line does nothing. Did you mean to put it inside an if (...)?' });
        }
        return;
      case 'If':
        checkExpr(s.test);
        lintCondition(s.test, 'if');
        lintBody(s.cons, 'if', s.test.loc.endLine);
        checkStmt(s.cons, fn);
        if (s.alt) checkStmt(s.alt, fn);
        return;
      case 'For': {
        scopes.push(new Map());
        if (s.init) checkStmt(s.init, fn);
        checkExpr(s.test);
        checkExpr(s.update);
        lintCondition(s.test, 'for');
        const upd = assignedVars(s.update);
        const tv = identsIn(s.test);
        if (s.test && upd.size && ![...upd].some((v) => tv.has(v))) {
          warn({
            category: 'logic',
            title: `The for loop updates ${[...upd].join(', ')} but its condition checks ${[...tv].join(', ') || 'nothing'}`,
            line: s.loc.line,
            doing: `\`${text(s.update!)}\` changes ${[...upd].join(', ')}, while the condition \`${text(s.test)}\` never looks at it. The condition may never become false.`,
            should: 'Usually the update changes the same variable the condition tests (for (int j = 0; j < n; j++)).',
            hint: 'Check for a copy-paste slip such as i++ in a j loop.',
          });
        }
        if (s.test && s.test.kind === 'Binary' && s.update && s.update.kind === 'Update' && s.update.arg.kind === 'Ident') {
          const v = s.update.arg.name;
          const op = s.test.op;
          const leftIsVar = s.test.l.kind === 'Ident' && s.test.l.name === v;
          const goingUp = s.update.op === '++';
          if (leftIsVar && ((goingUp && (op === '>' || op === '>=')) || (!goingUp && (op === '<' || op === '<=')))) {
            warn({
              category: 'logic',
              title: `Loop direction mismatch: ${v}${s.update.op} with condition ${text(s.test)}`,
              line: s.loc.line,
              doing: `${v} ${goingUp ? 'increases' : 'decreases'} every iteration, but the loop keeps going while \`${text(s.test)}\`. Either it never runs or it never stops.`,
              should: goingUp ? `When counting up, the condition is usually ${v} < limit.` : `When counting down, the condition is usually ${v} >= 0.`,
              hint: `Check whether you meant ${goingUp ? `${v}--` : `${v}++`} or the opposite comparison.`,
            });
          }
        }
        lintBody(s.body, 'for', s.loc.line);
        checkStmt(s.body, fn);
        scopes.pop();
        return;
      }
      case 'ForRange':
        checkExpr(s.iter);
        scopes.push(new Map([[s.name, s.varType.name === 'auto' ? exprType(s.iter)?.args?.[0] ?? { name: 'auto' } : s.varType]]));
        checkStmt(s.body, fn);
        scopes.pop();
        return;
      case 'While':
        checkExpr(s.test);
        lintCondition(s.test, 'while');
        lintBody(s.body, 'while', s.test.loc.endLine);
        checkStmt(s.body, fn);
        return;
      case 'DoWhile':
        checkStmt(s.body, fn);
        checkExpr(s.test);
        return;
      case 'Return':
        checkExpr(s.value);
        if (fn && fn.ret.name === 'void' && s.value) err({ category: 'compile', title: `${fn.name}() is void but returns a value`, line: s.loc.line, hint: `Change the return type, or write just return;` });
        if (fn && fn.ret.name !== 'void' && !s.value && fn.name !== 'main') err({ category: 'compile', title: `${fn.name}() must return a ${fn.ret.name} value`, line: s.loc.line });
        return;
      case 'Switch':
        checkExpr(s.disc);
        s.cases.forEach((c) => {
          checkExpr(c.test);
          c.body.forEach((x) => checkStmt(x, fn));
        });
        return;
      default:
    }
  };

  if (isC) {
    // C has no C++ library: point at the C way of doing things
    const cppOnly: [RegExp, string, string][] = [
      [/\bcout\b/, 'cout is C++ — C prints with printf', 'Write printf("%d\\n", x); (and #include <stdio.h>).'],
      [/\bcin\b/, 'cin is C++ — C reads input with scanf', 'Write scanf("%d", &x);'],
      [/\bvector\s*</, 'vector is C++ — C uses plain arrays', 'Declare an array: int arr[100]; and keep the size in a variable n.'],
      [/\bstring\s+\w/, 'string is C++ — C uses char arrays', 'Declare char s[100]; and read it with scanf("%s", s);'],
      [/\bstack\s*</, 'stack<> is C++ — in C, use an array and a top index', 'int st[100]; int top = -1; push: st[++top] = x; pop: top--;'],
      [/\bqueue\s*</, 'queue<> is C++ — in C, use an array with front/rear indexes', 'int q[100]; int front = 0, rear = 0;'],
      [/\busing\s+namespace\b/, '"using namespace" is C++, not C', 'Remove the line; C has no namespaces.'],
      [/\w\s*&\s*\w+\s*[,)]/, 'C has no references (int& x)', 'Pass arrays (they are shared automatically) or return the new value.'],
    ];
    const lines = prog.src.split('\n');
    for (const [re, title, hint] of cppOnly) {
      const ln = lines.findIndex((l) => re.test(l.replace(/\/\/.*$/, '').replace(/"(?:[^"\\]|\\.)*"/g, '""')) && !/^\s*#/.test(l));
      if (ln >= 0) {
        if (title.startsWith('C has no references') && /scanf/.test(lines[ln])) continue;
        diags.push({ severity: 'error', category: 'compile', title, line: ln + 1, doing: `This is ${lang === 'c' ? 'C++' : ''} syntax, but the program is being compiled as C.`, hint });
        break;
      }
    }
    if (diags.some((d) => d.severity === 'error')) return diags;
  }

  for (const g of prog.globals) checkStmt(g, null);
  for (const f of prog.funcs) {
    scopes.push(new Map(f.params.map((p) => [p.name, p.isArray ? { name: 'array', args: [p.type] } : p.type])));
    // by-value swap helper: a classic beginner bug
    if (/swap/i.test(f.name) && f.params.length === 2 && !java && !isC && f.params.every((p) => !p.type.ref && !p.isArray && ['int', 'll', 'double', 'char'].includes(p.type.name))) {
      warn({
        category: 'logic',
        title: `${f.name}() receives copies, so it cannot swap the caller's values`,
        line: f.loc.line,
        doing: `Parameters ${f.params.map((p) => p.name).join(' and ')} are passed by value: the function swaps its own copies, and the original variables stay unchanged.`,
        should: 'To modify the caller\'s variables, the parameters must be references.',
        hint: `Add & to the parameter types: ${f.name}(${f.params.map((p) => `${p.type.name === 'll' ? 'long long' : p.type.name}& ${p.name}`).join(', ')}).`,
      });
    }
    f.params.forEach((p) => {
      if (p.type.name === 'vector' && !p.type.ref && !java) {
        const modifies = JSON.stringify(f.body).includes(`"name":"${p.name}"`) && /"kind":"Assign"|"name":"push_back"|"name":"swap"/.test(JSON.stringify(f.body));
        if (modifies) {
          warn({
            category: 'logic',
            title: `${f.name}() gets a copy of vector ${p.name}`,
            line: p.loc.line,
            doing: `vector<…> ${p.name} (without &) is copied when the function is called. Changes inside ${f.name}() are made to the copy and are lost when it returns.`,
            should: `If ${f.name}() should change the caller's vector, pass it by reference.`,
            hint: `Write vector<${p.type.args?.[0]?.name ?? 'int'}>& ${p.name}.`,
          });
        }
      }
    });
    checkStmt(f.body, f);
    scopes.pop();
    // non-void function without any return
    if (f.ret.name !== 'void' && f.name !== 'main' && !JSON.stringify(f.body).includes('"kind":"Return"')) {
      err({ category: 'compile', title: `${f.name}() never returns a value`, line: f.loc.line, hint: `Add a return statement — ${f.name} is declared to return ${f.ret.name}.` });
    }
  }
  return diags;
}
