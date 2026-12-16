/*
 * WHAT THIS FILE DOES
 *   The parser for C++, C and Java: turns the tokens from the lexer into the program
 *   tree (AST) that the interpreter runs.
 *
 * HOW IT WORKS
 *   - Recursive descent: one function per grammar rule (parseStatement, parseExpr,
 *     parseUnary, parsePrimary...), following operator precedence.
 *   - Java mode reads the class wrapper, modifiers (public static ...), int[] arrays,
 *     `new`, `.length` and qualified calls such as System.out.println.
 *   - C mode allows `&x` (only used with scanf).
 *   - Error messages are written for beginners: a missing ';' points at the end of
 *     the previous line, an unclosed '{' says where it was opened, and features that
 *     are not supported (pointers, classes, maps...) say so with an alternative.
 */
import { lex, CompileError, type Token } from './lexer';
import type { Declarator, Expr, FuncDecl, Lang, Loc, Param, Program, Stmt, TypeSpec } from './ast';

const TYPE_WORDS = new Set([
  'int', 'long', 'short', 'unsigned', 'signed', 'double', 'float', 'bool', 'char', 'string', 'void', 'auto',
  'vector', 'stack', 'queue', 'const', 'static', 'size_t',
]);

const UNSUPPORTED_KEYWORDS: Record<string, string> = {
  struct: 'Structs are not supported by the visualizer yet. Linked lists and trees (which need struct + pointers) are planned modules.',
  class: 'Classes are not supported by the visualizer yet.',
  new: 'Dynamic allocation with new is not supported by the visualizer yet. Use vector<int> instead.',
  delete: 'delete is not supported by the visualizer yet.',
  template: 'Templates are not supported by the visualizer yet.',
  typedef: 'typedef is not supported yet. Write the full type (e.g. long long) instead.',
  goto: 'goto is not supported.',
  map: 'std::map is not supported yet. Use an array or vector for frequency counting (e.g. int freq[26]).',
  unordered_map: 'unordered_map is not supported yet. Use an array or vector for counting.',
  set: 'std::set is not supported yet.',
  pair: 'std::pair is not supported yet.',
  nullptr: 'Pointers (nullptr) are not supported by the visualizer yet.',
  NULL: 'Pointers (NULL) are not supported by the visualizer yet.',
};

// Java type words → internal type names
const JAVA_TYPES: Record<string, string> = {
  int: 'int', short: 'int', byte: 'int', long: 'll', double: 'double', float: 'double', boolean: 'bool', char: 'char',
  String: 'string', void: 'void', var: 'auto', Integer: 'int', Long: 'll', Double: 'double', Boolean: 'bool', Character: 'char',
  ArrayList: 'vector', List: 'vector', Stack: 'stack', Queue: 'queue', LinkedList: 'queue', ArrayDeque: 'queue', Deque: 'queue', Scanner: 'scanner',
};
const JAVA_MODIFIERS = new Set(['public', 'private', 'protected', 'static', 'final', 'abstract']);
const JAVA_STATIC_CLASSES = new Set(['System', 'Math', 'Arrays', 'Integer', 'Long', 'Double', 'Character', 'String', 'Collections']);
const JAVA_UNSUPPORTED: Record<string, string> = {
  HashMap: 'HashMap is not supported yet. Use an array for counting (e.g. int[] freq = new int[26]).',
  Map: 'Map is not supported yet. Use arrays instead.',
  HashSet: 'HashSet is not supported yet.',
  Set: 'Set is not supported yet.',
  interface: 'Interfaces are not supported by the visualizer yet.',
  null: 'null references are not supported by the visualizer yet (linked lists and trees are planned).',
  this: '"this" / objects are not supported yet — write static methods.',
  StringBuilder: 'StringBuilder is not supported yet. Use String concatenation or a char[] array.',
};

export function parse(src: string, lang: Lang = 'cpp'): Program {
  const { tokens, includes } = lex(src);
  const prog = new Parser(tokens, src, includes, lang).parseProgram();
  prog.lang = lang;
  return prog;
}

class Parser {
  pos = 0;
  constructor(
    private toks: Token[],
    private src: string,
    private includes: string[],
    private lang: Lang = 'cpp',
  ) {}
  get java() {
    return this.lang === 'java';
  }

  peek(k = 0): Token {
    return this.toks[Math.min(this.pos + k, this.toks.length - 1)];
  }
  next(): Token {
    const t = this.toks[this.pos];
    if (this.pos < this.toks.length - 1) this.pos++;
    return t;
  }
  prev(): Token {
    return this.toks[Math.max(0, this.pos - 1)];
  }
  is(v: string, k = 0): boolean {
    const t = this.peek(k);
    return (t.t === 'op' || t.t === 'id') && t.v === v;
  }
  accept(v: string): boolean {
    if (this.is(v)) {
      this.next();
      return true;
    }
    return false;
  }

  locFrom(start: Token): Loc {
    const end = this.prev();
    return { line: start.line, col: start.col, endLine: end.endLine, endCol: end.endCol, start: start.start, end: end.end };
  }

  fail(title: string, tok: Token, hint?: string, category: 'syntax' | 'unsupported' = 'syntax'): never {
    throw new CompileError({
      severity: 'error',
      category,
      title,
      line: tok.line,
      col: tok.col,
      endCol: tok.endCol,
      hint,
    });
  }

  describe(t: Token): string {
    if (t.t === 'eof') return 'the end of the file';
    if (t.t === 'str') return `"${t.v}"`;
    if (t.t === 'char') return `'${t.v}'`;
    return `'${t.v}'`;
  }

  expect(v: string, context?: string): Token {
    if (this.is(v)) return this.next();
    const got = this.peek();
    const prev = this.prev();
    if (v === ';') {
      // the classic: missing semicolon -> point at the end of the previous line
      if (got.line > prev.endLine || got.t === 'eof') {
        throw new CompileError({
          severity: 'error',
          category: 'syntax',
          title: `Missing semicolon ';' at the end of line ${prev.endLine}`,
          line: prev.endLine,
          col: prev.endCol,
          endCol: prev.endCol + 1,
          doing: `The statement on line ${prev.endLine} ends without a ';', so the compiler reads it together with the next line and gets confused.`,
          should: 'Every C++ statement (declarations, assignments, function calls, return, ...) must end with a semicolon.',
          hint: `Add ';' after ${this.describe(prev)} on line ${prev.endLine}.`,
        });
      }
      this.fail(
        `Expected ';' ${context ?? ''} but found ${this.describe(got)}`.replace(/\s+/g, ' '),
        got,
        'Check this line for a missing operator, a missing semicolon, or an extra word.',
      );
    }
    if (v === ')' || v === ']' || v === '}') {
      const open = v === ')' ? '(' : v === ']' ? '[' : '{';
      this.fail(
        `Expected '${v}' ${context ?? ''} but found ${this.describe(got)}`.replace(/\s+/g, ' '),
        got.t === 'eof' ? prev : got,
        `Every '${open}' needs a matching '${v}'. Count the brackets on this statement.`,
      );
    }
    this.fail(`Expected '${v}' ${context ?? ''} but found ${this.describe(got)}`.replace(/\s+/g, ' '), got);
  }

  expectIdent(what: string): Token {
    const t = this.peek();
    if (t.t !== 'id') this.fail(`Expected ${what} but found ${this.describe(t)}`, t);
    if (TYPE_WORDS.has(t.v) || ['if', 'for', 'while', 'return', 'else'].includes(t.v)) {
      this.fail(`'${t.v}' is a C++ keyword and cannot be used as ${what}`, t, 'Choose a different name.');
    }
    return this.next();
  }

  checkUnsupported(t: Token) {
    if (this.java) {
      if (t.t === 'id' && JAVA_UNSUPPORTED[t.v]) this.fail(`'${t.v}' is not supported yet`, t, JAVA_UNSUPPORTED[t.v], 'unsupported');
      return;
    }
    if (t.t === 'id' && UNSUPPORTED_KEYWORDS[t.v]) {
      this.fail(`'${t.v}' is not supported yet`, t, UNSUPPORTED_KEYWORDS[t.v], 'unsupported');
    }
  }

  // ---------- types ----------
  isTypeStart(k = 0): boolean {
    const t = this.peek(k);
    if (t.t !== 'id') return false;
    if (this.java) {
      if (t.v === 'final' || t.v === 'static') return true;
      if (!(t.v in JAVA_TYPES)) return false;
      // `String.valueOf(...)`, `Integer.MAX_VALUE` are expressions, not declarations
      if (this.is('.', k + 1)) return false;
      return true;
    }
    if (t.v === 'std' && this.is('::', k + 1)) return this.isTypeStart(k + 2);
    return TYPE_WORDS.has(t.v);
  }

  splitShr() {
    // vector<vector<int>> : the lexer produced '>>' — split into two '>'
    const t = this.peek();
    if (t.t === 'op' && t.v === '>>') {
      const a: Token = { ...t, v: '>', end: t.start + 1, endCol: t.col + 1 };
      const b: Token = { ...t, v: '>', start: t.start + 1, col: t.col + 1 };
      this.toks.splice(this.pos, 1, a, b);
    }
  }

  parseJavaType(): TypeSpec {
    let isConst = false;
    while (this.peek().t === 'id' && JAVA_MODIFIERS.has(this.peek().v)) if (this.next().v === 'final') isConst = true;
    const t = this.next();
    const name = JAVA_TYPES[t.v];
    if (!name) this.fail(`Unknown type '${t.v}'`, t, JAVA_UNSUPPORTED[t.v]);
    let spec: TypeSpec = { name, isConst };
    if (this.is('<')) {
      this.next();
      if (this.is('>')) spec.args = [{ name: 'dyn' }];
      else {
        spec.args = [this.parseJavaType()];
        if (this.is(',')) this.fail('Generic types with several parameters (like Map<K, V>) are not supported', this.peek(), undefined, 'unsupported');
      }
      this.splitShr();
      this.expect('>', `to close ${t.v}<...>`);
    } else if (['vector', 'stack', 'queue'].includes(name)) spec.args = [{ name: 'dyn' }];
    while (this.is('[') && this.is(']', 1)) {
      this.pos += 2;
      spec = { name: 'array', args: [spec], isConst };
    }
    return spec;
  }

  parseType(): TypeSpec {
    if (this.java) return this.parseJavaType();
    let isConst = false;
    while (this.is('const') || this.is('static')) {
      if (this.next().v === 'const') isConst = true;
    }
    if (this.is('std') && this.is('::', 1)) this.pos += 2;
    const t = this.next();
    let name: string;
    let args: TypeSpec[] | undefined;
    switch (t.v) {
      case 'unsigned':
      case 'signed':
        if (this.is('long')) {
          this.next();
          if (this.is('long')) this.next();
          if (this.is('int')) this.next();
          name = 'll';
        } else if (this.is('char')) {
          this.next();
          name = 'char';
        } else {
          if (this.is('int') || this.is('short')) this.next();
          name = 'int';
        }
        break;
      case 'long':
        if (this.is('double')) {
          this.next();
          name = 'double';
          break;
        }
        if (this.is('long')) this.next();
        if (this.is('int')) this.next();
        name = 'll';
        break;
      case 'short':
        if (this.is('int')) this.next();
        name = 'int';
        break;
      case 'size_t':
        name = 'll';
        break;
      case 'float':
        name = 'double';
        break;
      case 'int':
      case 'double':
      case 'bool':
      case 'char':
      case 'string':
      case 'void':
      case 'auto':
        name = t.v;
        break;
      case 'vector':
      case 'stack':
      case 'queue': {
        name = t.v;
        this.expect('<', `after ${t.v}`);
        if (!this.isTypeStart()) this.fail(`Expected an element type inside ${t.v}<...>`, this.peek(), `For example: ${t.v}<int>`);
        args = [this.parseType()];
        this.splitShr();
        this.expect('>', `to close ${t.v}<...>`);
        break;
      }
      default:
        this.fail(`Unknown type '${t.v}'`, t);
    }
    while (this.is('const')) {
      this.next();
      isConst = true;
    }
    const spec: TypeSpec = { name, args, isConst };
    if (this.is('*')) {
      this.fail('Pointers are not supported by the visualizer yet', this.peek(), 'Use arrays, vectors and references (int& x) instead. Linked lists with pointers are a planned module.', 'unsupported');
    }
    if (this.accept('&')) spec.ref = true;
    return spec;
  }

  // ---------- program ----------
  parseJavaProgram(): Program {
    const funcs: FuncDecl[] = [];
    const globals: (Stmt & { kind: 'VarDecl' })[] = [];
    while (this.is('import') || this.is('package')) {
      while (!this.is(';') && this.peek().t !== 'eof') this.next();
      this.expect(';');
    }
    while (this.peek().t === 'id' && JAVA_MODIFIERS.has(this.peek().v)) this.next();
    if (!this.is('class')) {
      this.fail('A Java program must be inside a class', this.peek(), 'Wrap your code: public class Main { public static void main(String[] args) { ... } }');
    }
    this.next();
    this.expectIdent('a class name');
    this.expect('{', 'to start the class body');
    while (!this.is('}')) {
      if (this.peek().t === 'eof') this.expect('}', 'to close the class');
      if (this.accept(';')) continue;
      const start = this.peek();
      while (this.peek().t === 'id' && JAVA_MODIFIERS.has(this.peek().v) && !(this.is('final') && false)) {
        if (this.is('final')) break;
        this.next();
      }
      if (this.is('class')) this.fail('Nested classes are not supported by the visualizer yet', this.peek(), 'Write static methods inside the single public class.', 'unsupported');
      if (!this.isTypeStart()) this.fail(`Unexpected ${this.describe(this.peek())} in the class body`, this.peek(), 'Class members are methods (static int f(...) { }) or fields (static int count = 0;).');
      const type = this.parseType();
      const nameTok = this.expectIdent('a method or field name');
      if (this.is('(')) {
        const fn = this.parseFunctionRest(type, nameTok, start);
        if (fn) {
          if (fn.name === 'main') fn.params = [];
          funcs.push(fn);
        }
      } else globals.push(this.parseDeclRest(type, nameTok, start));
    }
    this.expect('}');
    if (this.peek().t !== 'eof') this.fail('Only one class per program is supported', this.peek(), undefined, 'unsupported');
    return { funcs, globals, includes: this.includes, src: this.src };
  }

  parseProgram(): Program {
    if (this.java) return this.parseJavaProgram();
    const funcs: FuncDecl[] = [];
    const globals: (Stmt & { kind: 'VarDecl' })[] = [];
    while (this.peek().t !== 'eof') {
      if (this.is('using')) {
        while (!this.is(';') && this.peek().t !== 'eof') this.next();
        this.expect(';', 'after using namespace std');
        continue;
      }
      if (this.accept(';')) continue;
      this.checkUnsupported(this.peek());
      if (!this.isTypeStart()) {
        const t = this.peek();
        this.fail(
          `Unexpected ${this.describe(t)} outside of any function`,
          t,
          'At the top level you can only declare functions (like int main() { ... }) or global variables. Statements must go inside a function body. Check for an extra or missing } above.',
        );
      }
      const start = this.peek();
      const type = this.parseType();
      const nameTok = this.expectIdent('a function or variable name');
      if (this.is('(') && (this.isTypeStart(1) || this.is(')', 1))) {
        const fn = this.parseFunctionRest(type, nameTok, start);
        if (fn) funcs.push(fn);
      } else {
        const decl = this.parseDeclRest(type, nameTok, start);
        globals.push(decl);
      }
    }
    return { funcs, globals, includes: this.includes, src: this.src };
  }

  parseFunctionRest(ret: TypeSpec, nameTok: Token, start: Token): FuncDecl | null {
    this.expect('(');
    const params: Param[] = [];
    if (!this.is(')')) {
      if (this.is('void') && this.is(')', 1)) this.next();
      else {
        do {
          const pStart = this.peek();
          if (!this.isTypeStart()) this.fail(`Expected a parameter type but found ${this.describe(pStart)}`, pStart, 'Parameters look like: int n, vector<int>& arr');
          const type = this.parseType();
          let name = '';
          if (this.peek().t === 'id') name = this.expectIdent('a parameter name').v;
          let isArray = false;
          while (this.accept('[')) {
            if (!this.is(']')) this.parseExpr();
            this.expect(']');
            isArray = true;
          }
          params.push({ type, name, isArray, loc: this.locFrom(pStart) });
        } while (this.accept(','));
      }
    }
    this.expect(')', `to close the parameter list of ${nameTok.v}()`);
    if (this.accept(';')) return null; // prototype
    if (!this.is('{')) this.fail(`Expected '{' to start the body of ${nameTok.v}()`, this.peek());
    const body = this.parseBlock();
    return { kind: 'Func', ret, name: nameTok.v, params, body, loc: { ...this.locFrom(start), line: nameTok.line } };
  }

  parseDeclarator(type: TypeSpec, nameTok: Token): Declarator {
    const dims: (Expr | null)[] = [];
    while (this.accept('[')) {
      if (this.is(']')) dims.push(null);
      else dims.push(this.parseExpr());
      this.expect(']', 'to close the array size');
    }
    const d: Declarator = { name: nameTok.v, dims, loc: this.locFrom(nameTok) };
    if (this.accept('=')) {
      d.init = this.parseAssign();
    } else if (this.is('(') ) {
      this.next();
      d.ctorArgs = [];
      if (!this.is(')')) {
        do d.ctorArgs.push(this.parseAssign());
        while (this.accept(','));
      }
      this.expect(')');
    } else if (this.is('{')) {
      d.init = this.parsePrimary();
    }
    void type;
    d.loc = this.locFrom(nameTok);
    return d;
  }

  parseDeclRest(type: TypeSpec, firstName: Token, start: Token): Stmt & { kind: 'VarDecl' } {
    const decls: Declarator[] = [this.parseDeclarator(type, firstName)];
    while (this.accept(',')) {
      const ref = this.accept('&');
      const n = this.expectIdent('a variable name');
      const d = this.parseDeclarator(type, n);
      if (ref) this.fail('Declaring a reference in a list is not supported', n);
      decls.push(d);
    }
    this.expect(';', 'after the declaration');
    return { kind: 'VarDecl', type, decls, loc: this.locFrom(start) };
  }

  // ---------- statements ----------
  parseBlock(): Stmt & { kind: 'Block' } {
    const start = this.expect('{');
    const body: Stmt[] = [];
    while (!this.is('}')) {
      if (this.peek().t === 'eof') {
        throw new CompileError({
          severity: 'error',
          category: 'syntax',
          title: `The '{' on line ${start.line} is never closed`,
          line: start.line,
          col: start.col,
          endCol: start.endCol,
          doing: 'The compiler reached the end of the file while still inside this block.',
          should: "Every '{' needs a matching '}'.",
          hint: `Add a '}' where the block that starts on line ${start.line} should end.`,
        });
      }
      body.push(this.parseStmt());
    }
    this.expect('}');
    return { kind: 'Block', body, loc: this.locFrom(start) };
  }

  parseStmt(): Stmt {
    const t = this.peek();
    this.checkUnsupported(t);
    if (this.is('{')) return this.parseBlock();
    if (this.is(';')) {
      this.next();
      return { kind: 'Empty', loc: this.locFrom(t) };
    }
    if (t.t === 'id') {
      switch (t.v) {
        case 'if': {
          this.next();
          this.expect('(', "after 'if'");
          const test = this.parseExpr();
          this.expect(')', 'to close the if condition');
          const cons = this.parseStmt();
          let alt: Stmt | undefined;
          if (this.accept('else')) alt = this.parseStmt();
          return { kind: 'If', test, cons, alt, loc: this.locFrom(t) };
        }
        case 'else':
          this.fail("'else' without a matching 'if'", t, "An else must come right after the if block. Check for a stray ';' after the if's closing ')' or '}'.");
        // eslint-disable-next-line no-fallthrough
        case 'while': {
          this.next();
          this.expect('(', "after 'while'");
          const test = this.parseExpr();
          this.expect(')', 'to close the while condition');
          const headerEnd = this.prev().end;
          const body = this.parseStmt();
          return { kind: 'While', test, body, loc: this.locFrom(t), headerEnd };
        }
        case 'do': {
          this.next();
          const body = this.parseStmt();
          const w = this.expect('while', 'after the do { ... } block');
          this.expect('(');
          const test = this.parseExpr();
          this.expect(')');
          this.expect(';', 'after do-while');
          return { kind: 'DoWhile', test, body, loc: this.locFrom(t), testLoc: this.locFrom(w) };
        }
        case 'for':
          return this.parseFor();
        case 'return': {
          this.next();
          let value: Expr | undefined;
          if (!this.is(';')) value = this.parseExpr();
          this.expect(';', 'after return');
          return { kind: 'Return', value, loc: this.locFrom(t) };
        }
        case 'break':
          this.next();
          this.expect(';', 'after break');
          return { kind: 'Break', loc: this.locFrom(t) };
        case 'continue':
          this.next();
          this.expect(';', 'after continue');
          return { kind: 'Continue', loc: this.locFrom(t) };
        case 'switch':
          return this.parseSwitch();
        case 'using':
          while (!this.is(';') && this.peek().t !== 'eof') this.next();
          this.expect(';');
          return { kind: 'Empty', loc: this.locFrom(t) };
      }
      if (this.isTypeStart() && !this.isConstructExprStart()) {
        const type = this.parseType();
        const n = this.expectIdent('a variable name');
        if (this.is('(') && this.looksLikeFunctionDecl()) {
          this.fail('Functions cannot be defined inside another function', n, 'Move this function outside of main (above it).');
        }
        return this.parseDeclRest(type, n, t);
      }
    }
    const expr = this.parseExpr();
    this.expect(';', 'after the expression');
    return { kind: 'ExprStmt', expr, loc: this.locFrom(t) };
  }

  /** `vector<int>(5)` or `string(3,'a')` used as an expression statement start */
  isConstructExprStart(): boolean {
    return false;
  }

  looksLikeFunctionDecl(): boolean {
    // name ( type ...
    return this.isTypeStart(1) || this.is(')', 1) && this.is('{', 2);
  }

  parseFor(): Stmt {
    const t = this.next();
    this.expect('(', "after 'for'");
    let init: Stmt | undefined;
    if (this.isTypeStart()) {
      const ds = this.peek();
      const type = this.parseType();
      const n = this.expectIdent('a loop variable name');
      if (this.accept(':')) {
        const iter = this.parseExpr();
        this.expect(')', 'to close the range-for header');
        const headerEnd = this.prev().end;
        const body = this.parseStmt();
        return { kind: 'ForRange', varType: type, name: n.v, iter, body, loc: this.locFrom(t), headerEnd };
      }
      init = this.parseDeclRest(type, n, ds);
    } else if (this.is(';')) {
      this.next();
    } else {
      const es = this.peek();
      const e = this.parseExpr();
      if (this.is(',')) this.fail("Comma-separated expressions in a for header are not supported yet", this.peek());
      this.expect(';', "in the for header (for (init; condition; update))");
      init = { kind: 'ExprStmt', expr: e, loc: this.locFrom(es) };
    }
    let test: Expr | undefined;
    if (!this.is(';')) test = this.parseExpr();
    if (this.is(')')) {
      this.fail(
        "The for header needs two semicolons: for (init; condition; update)",
        this.peek(),
        "You have only one ';' — add the missing part, e.g. for (int i = 0; i < n; i++).",
      );
    }
    this.expect(';', 'after the for loop condition');
    let update: Expr | undefined;
    if (!this.is(')')) update = this.parseExpr();
    if (this.is(';')) this.fail("Too many ';' in the for header", this.peek(), 'A for header has exactly three parts: for (init; condition; update)');
    this.expect(')', 'to close the for header');
    const headerEnd = this.prev().end;
    const body = this.parseStmt();
    return { kind: 'For', init, test, update, body, loc: this.locFrom(t), headerEnd };
  }

  parseSwitch(): Stmt {
    const t = this.next();
    this.expect('(');
    const disc = this.parseExpr();
    this.expect(')');
    this.expect('{');
    const cases: { test?: Expr; body: Stmt[]; loc: Loc }[] = [];
    while (!this.is('}')) {
      const ct = this.peek();
      if (this.accept('case')) {
        const test = this.parseTernary();
        this.expect(':', 'after case value');
        cases.push({ test, body: [], loc: this.locFrom(ct) });
      } else if (this.accept('default')) {
        this.expect(':', 'after default');
        cases.push({ body: [], loc: this.locFrom(ct) });
      } else {
        if (!cases.length) this.fail('Expected case or default inside switch', ct);
        if (ct.t === 'eof') this.expect('}');
        cases[cases.length - 1].body.push(this.parseStmt());
      }
    }
    this.expect('}');
    return { kind: 'Switch', disc, cases, loc: this.locFrom(t) };
  }

  // ---------- expressions ----------
  parseExpr(): Expr {
    return this.parseAssign();
  }

  parseAssign(): Expr {
    const start = this.peek();
    const left = this.parseTernary();
    const t = this.peek();
    if (t.t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '<<=', '>>=', '&=', '|=', '^='].includes(t.v)) {
      this.next();
      const value = this.parseAssign();
      if (!['Ident', 'Index'].includes(left.kind)) {
        this.fail('The left side of an assignment must be a variable or an array element', start, 'You can only assign to things like x, arr[i] or v[i][j].');
      }
      return { kind: 'Assign', op: t.v, target: left, value, loc: this.locFrom(start) };
    }
    return left;
  }

  parseTernary(): Expr {
    const start = this.peek();
    const test = this.parseBin(0);
    if (this.accept('?')) {
      const cons = this.parseAssign();
      this.expect(':', 'in the ?: expression');
      const alt = this.parseAssign();
      return { kind: 'Cond', test, cons, alt, loc: this.locFrom(start) };
    }
    return test;
  }

  static PREC: string[][] = [
    ['||'],
    ['&&'],
    ['|'],
    ['^'],
    ['&'],
    ['==', '!='],
    ['<', '<=', '>', '>='],
    ['<<', '>>'],
    ['+', '-'],
    ['*', '/', '%'],
  ];

  parseBin(level: number): Expr {
    if (level >= Parser.PREC.length) return this.parseUnary();
    const start = this.peek();
    let left = this.parseBin(level + 1);
    for (;;) {
      const t = this.peek();
      if (t.t === 'op' && Parser.PREC[level].includes(t.v)) {
        this.next();
        if (t.v === '=' ) break;
        if ((t.v === '<' || t.v === '>') && this.is('=')) {
          this.fail(`'${t.v} =' has a space in it`, t, `Write '${t.v}=' without a space.`);
        }
        const right = this.parseBin(level + 1);
        left = { kind: 'Binary', op: t.v, l: left, r: right, loc: this.locFrom(start) };
      } else if (t.t === 'op' && t.v === '=' && this.is('>', 1) && level === 6) {
        this.fail("'=>' is not a C++ operator", t, "Did you mean '>=' (greater than or equal)?");
      } else break;
    }
    return left;
  }

  parseUnary(): Expr {
    const t = this.peek();
    if (t.t === 'op') {
      if (t.v === '++' || t.v === '--') {
        this.next();
        const arg = this.parseUnary();
        return { kind: 'Update', op: t.v, prefix: true, arg, loc: this.locFrom(t) };
      }
      if (t.v === '!' || t.v === '-' || t.v === '+' || t.v === '~') {
        this.next();
        const arg = this.parseUnary();
        return { kind: 'Unary', op: t.v, arg, loc: this.locFrom(t) };
      }
      if (t.v === '&' && this.lang === 'c') {
        this.next();
        const arg = this.parseUnary();
        return { kind: 'Unary', op: '&', arg, loc: this.locFrom(t) };
      }
      if (t.v === '*' || t.v === '&') {
        this.fail(`Pointer operator '${t.v}' is not supported by the visualizer yet`, t, 'Use array indexing (arr[i]) and references in parameters (int& x) instead.', 'unsupported');
      }
      if (t.v === '(' && this.isTypeStart(1)) {
        // C-style cast: (int) x
        let k = 1;
        while (this.peek(k).t === 'id' || this.is('<', k) || this.is('>', k) || this.is('::', k)) k++;
        if (this.is(')', k)) {
          this.next();
          const type = this.parseType();
          this.expect(')');
          const arg = this.parseUnary();
          return { kind: 'Cast', type, arg, loc: this.locFrom(t) };
        }
      }
    }
    if (t.t === 'id' && t.v === 'sizeof') {
      this.next();
      this.expect('(', 'after sizeof');
      let e: Expr;
      if (this.isTypeStart()) {
        const type = this.parseType();
        this.expect(')');
        e = { kind: 'Sizeof', type, loc: this.locFrom(t) };
      } else {
        const arg = this.parseExpr();
        this.expect(')');
        e = { kind: 'Sizeof', arg, loc: this.locFrom(t) };
      }
      return e;
    }
    return this.parsePostfix();
  }

  parsePostfix(): Expr {
    const start = this.peek();
    let e = this.parsePrimary();
    for (;;) {
      if (this.is('[')) {
        this.next();
        const index = this.parseExpr();
        this.expect(']', 'to close the array index');
        e = { kind: 'Index', obj: e, index, loc: this.locFrom(start) };
      } else if (this.is('.')) {
        this.next();
        const name = this.expectIdent('a method name after "."');
        if (this.java && name.v === 'length' && !this.is('(')) {
          e = { kind: 'Method', obj: e, name: '__length', args: [], label: `${this.exprText(e)}.length`, loc: this.locFrom(start) } as Expr;
          continue;
        }
        if (!this.is('(')) {
          this.fail(`'.${name.v}' must be called like a function: .${name.v}()`, name, 'Struct members are not supported; methods like size() need parentheses.');
        }
        this.next();
        const args: Expr[] = [];
        if (!this.is(')')) {
          do args.push(this.parseAssign());
          while (this.accept(','));
        }
        this.expect(')', `to close .${name.v}(`);
        e = { kind: 'Method', obj: e, name: name.v, args, loc: this.locFrom(start) };
      } else if (this.is('++') || this.is('--')) {
        const op = this.next().v as '++' | '--';
        e = { kind: 'Update', op, prefix: false, arg: e, loc: this.locFrom(start) };
      } else if (this.is('->')) {
        this.fail("The '->' operator (pointers) is not supported yet", this.peek(), undefined, 'unsupported');
      } else break;
    }
    return e;
  }

  parsePrimary(): Expr {
    const t = this.peek();
    this.checkUnsupported(t);
    switch (t.t) {
      case 'num': {
        this.next();
        const value = t.v.startsWith('0x') ? parseInt(t.v, 16) : Number(t.v);
        return { kind: 'Num', value, isFloat: !!t.isFloat, loc: this.locFrom(t) };
      }
      case 'char':
        this.next();
        return { kind: 'Char', value: t.v, loc: this.locFrom(t) };
      case 'str': {
        this.next();
        let s = t.v;
        while (this.peek().t === 'str') s += this.next().v;
        return { kind: 'Str', value: s, loc: this.locFrom(t) };
      }
      case 'eof':
        this.fail('The code ended unexpectedly — an expression or a closing bracket is missing', this.prev());
    }
    if (this.is('(')) {
      this.next();
      const e = this.parseExpr();
      this.expect(')', 'to close the parenthesis');
      return e;
    }
    if (this.is('{')) {
      this.next();
      const items: Expr[] = [];
      if (!this.is('}')) {
        do {
          if (this.is('}')) break;
          items.push(this.parseAssign());
        } while (this.accept(','));
      }
      this.expect('}', 'to close the { ... } list');
      return { kind: 'InitList', items, loc: this.locFrom(t) };
    }
    if (t.t === 'id' && this.java) {
      if (t.v === 'new') return this.parseJavaNew();
      if (JAVA_STATIC_CLASSES.has(t.v) && this.is('.', 1)) {
        // qualified name: System.out.println, Math.max, Integer.MAX_VALUE
        let name = this.next().v;
        while (this.is('.') && this.peek(1).t === 'id') {
          this.next();
          name += '.' + this.next().v;
          if (this.is('(')) break;
        }
        if (this.is('(')) {
          this.next();
          const args: Expr[] = [];
          if (!this.is(')')) {
            do args.push(this.parseAssign());
            while (this.accept(','));
          }
          this.expect(')', `to close the call to ${name}(`);
          return { kind: 'Call', name, args, loc: this.locFrom(t), nameLoc: { line: t.line, col: t.col, endLine: t.endLine, endCol: t.endCol, start: t.start, end: t.end } };
        }
        return { kind: 'Ident', name, loc: this.locFrom(t) };
      }
    }
    if (t.t === 'id') {
      if (t.v === 'true' || t.v === 'false') {
        this.next();
        return { kind: 'Bool', value: t.v === 'true', loc: this.locFrom(t) };
      }
      if (t.v === 'std' && this.is('::', 1)) {
        this.pos += 2;
        return this.parsePrimary();
      }
      if (t.v === 'string' && this.is('::', 1)) {
        this.pos += 2;
        const n = this.next();
        if (n.v !== 'npos') this.fail(`string::${n.v} is not supported`, n);
        return { kind: 'Num', value: -1, isFloat: false, loc: this.locFrom(t) };
      }
      if (t.v === 'static_cast') {
        this.next();
        this.expect('<');
        const type = this.parseType();
        this.expect('>');
        this.expect('(');
        const arg = this.parseExpr();
        this.expect(')');
        return { kind: 'Cast', type, arg, loc: this.locFrom(t) };
      }
      if ((t.v === 'greater' || t.v === 'less') && this.is('<', 1)) {
        this.next();
        this.next();
        this.parseType();
        this.splitShr();
        this.expect('>');
        this.expect('(');
        this.expect(')');
        return { kind: 'Comparator', name: t.v, loc: this.locFrom(t) };
      }
      if (this.isTypeStart()) {
        const type = this.parseType();
        if (this.is('(') || this.is('{')) {
          const close = this.is('(') ? ')' : '}';
          this.next();
          const args: Expr[] = [];
          if (!this.is(close)) {
            do args.push(this.parseAssign());
            while (this.accept(','));
          }
          this.expect(close);
          if (['int', 'll', 'double', 'char', 'bool'].includes(type.name) && args.length === 1) {
            return { kind: 'Cast', type, arg: args[0], loc: this.locFrom(t) };
          }
          return { kind: 'Construct', type, args, loc: this.locFrom(t) };
        }
        this.fail(`Unexpected type '${t.v}' in an expression`, t, 'Declarations must be on their own statement, e.g. int x = 5;');
      }
      this.next();
      if (this.is('(')) {
        this.next();
        const args: Expr[] = [];
        if (!this.is(')')) {
          do args.push(this.parseAssign());
          while (this.accept(','));
        }
        this.expect(')', `to close the call to ${t.v}(`);
        return { kind: 'Call', name: t.v, args, loc: this.locFrom(t), nameLoc: { line: t.line, col: t.col, endLine: t.endLine, endCol: t.endCol, start: t.start, end: t.end } };
      }
      return { kind: 'Ident', name: t.v, loc: this.locFrom(t) };
    }
    this.fail(`Unexpected ${this.describe(t)}`, t, this.unexpectedHint(t));
  }

  exprText(e: Expr): string {
    return this.src.slice(e.loc.start, e.loc.end);
  }

  parseJavaNew(): Expr {
    const t = this.next(); // new
    const typeTok = this.next();
    const name = JAVA_TYPES[typeTok.v];
    if (!name) this.fail(`Cannot create '${typeTok.v}' with new`, typeTok, JAVA_UNSUPPORTED[typeTok.v] ?? 'Supported: new int[n], new ArrayList<>(), new Stack<>(), new LinkedList<>(), new Scanner(System.in).', 'unsupported');
    let elem: TypeSpec = { name };
    if (this.is('<')) {
      this.next();
      if (!this.is('>')) elem.args = [this.parseJavaType()];
      this.splitShr();
      this.expect('>');
    }
    if (this.is('[')) {
      // new int[n][m]  or  new int[]{...}
      const dims: Expr[] = [];
      let depth = 0;
      while (this.accept('[')) {
        depth++;
        if (!this.is(']')) dims.push(this.parseExpr());
        this.expect(']', 'to close the array size');
      }
      let type: TypeSpec = elem;
      for (let k = 0; k < depth; k++) type = { name: 'array', args: [type] };
      if (this.is('{')) {
        const init = this.parsePrimary();
        return { kind: 'Construct', type, args: [init], loc: this.locFrom(t) };
      }
      if (!dims.length) this.fail('An array needs a size: new int[n]', typeTok);
      return { kind: 'Construct', type, args: dims, loc: this.locFrom(t) };
    }
    if (['vector', 'stack', 'queue'].includes(name) && !elem.args) elem.args = [{ name: 'dyn' }];
    this.expect('(', `after new ${typeTok.v}`);
    const args: Expr[] = [];
    if (!this.is(')')) {
      do args.push(this.parseAssign());
      while (this.accept(','));
    }
    this.expect(')');
    if (name === 'scanner') return { kind: 'Construct', type: elem, args: [], loc: this.locFrom(t) };
    // new ArrayList<>(n) is a capacity, not a size: ignore it
    return { kind: 'Construct', type: elem, args: [], loc: this.locFrom(t) };
  }

  unexpectedHint(t: Token): string | undefined {
    if (t.v === ')') return "There is an extra ')' or something is missing before it.";
    if (t.v === '}') return "Something is missing before this '}' — maybe a value or a semicolon.";
    if (t.v === ';') return 'An expression is missing before this semicolon.';
    if (t.v === '=') return "Did you mean '==' (comparison)?";
    return undefined;
  }
}
