/*
 * WHAT THIS FILE DOES
 *   The Python front end: reads Python code (indentation and all) and translates it
 *   into the same program tree that C++, C and Java use, so the same interpreter and
 *   visualizer work for Python.
 *
 * HOW IT WORKS
 *   - lexPython() turns the text into tokens and converts indentation into INDENT /
 *     DEDENT tokens, ignoring line breaks inside brackets.
 *   - PyParser builds the tree: def, if/elif/else, while, for, return, global,
 *     assignments (including a, b = b, a), lists, slices, comprehensions, f-strings,
 *     and keyword arguments such as print(x, end="").
 *   - `for i in range(a, b, step)` becomes a counting loop, so i is drawn as a
 *     pointer; `for x in items` becomes a for-each loop.
 *   - The whole program (outside functions) becomes a function named "<module>".
 *   - Error messages match Python's own (IndentationError, expected ':') and add a
 *     hint, e.g. "Python uses 'and', not '&&'".
 */
import { CompileError, type Token } from '../cpp/lexer';
import type { Expr, FuncDecl, Loc, Param, Program, Stmt, TypeSpec } from '../cpp/ast';

/**
 * Python front-end: an indentation-aware lexer and a recursive-descent parser
 * that lowers a teaching subset of Python onto the shared AST, so the same
 * tracing interpreter, visualizer and error explanations work for Python.
 */

const DYN: TypeSpec = { name: 'dyn' };
type PTok = Token & { fstr?: boolean };

const OPS = ['**=', '//=', '>>=', '<<=', '**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '%=', '->', '<<', '>>', '&&', '||', '++', '--',
  '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', '{', '}', ',', ':', '.', ';', '!', '&', '|', '^', '~', '@'];

const UNSUPPORTED: Record<string, string> = {
  class: 'Classes are not supported by the visualizer yet. Use functions and lists.',
  lambda: 'lambda is not supported yet. Write a small def function instead.',
  try: 'try/except is not supported by the visualizer yet.',
  with: '"with" blocks are not supported by the visualizer.',
  yield: 'Generators (yield) are not supported by the visualizer.',
  async: 'async code is not supported.',
  await: 'async code is not supported.',
  del: 'del is not supported yet. Use list.pop(i) to remove an element.',
  nonlocal: 'nonlocal is not supported yet.',
  assert: 'assert is not supported yet. Use if ... : print(...) instead.',
  raise: 'raise is not supported yet.',
};

function syntaxErr(title: string, t: { line: number; col: number; endCol?: number }, hint?: string, category: 'syntax' | 'unsupported' = 'syntax'): never {
  throw new CompileError({ severity: 'error', category, title, line: t.line, col: t.col, endCol: t.endCol ?? t.col + 1, hint });
}

export function lexPython(src: string): PTok[] {
  const toks: PTok[] = [];
  const lines = src.split('\n');
  const indents = [0];
  let depth = 0; // bracket nesting: newlines inside brackets are ignored
  let offset = 0;
  const mk = (t: PTok['t'], v: string, line: number, col: number, start: number, end: number, extra: Partial<PTok> = {}): PTok => ({
    t, v, line, col, endLine: line, endCol: col + (end - start), start, end, ...extra,
  });
  for (let li = 0; li < lines.length; li++) {
    const raw = lines[li];
    const lineNo = li + 1;
    const lineStart = offset;
    offset += raw.length + 1;
    let i = 0;
    if (depth === 0) {
      // indentation of a logical line
      let width = 0;
      while (i < raw.length && (raw[i] === ' ' || raw[i] === '\t')) {
        width += raw[i] === '\t' ? 4 : 1;
        i++;
      }
      if (i >= raw.length || raw[i] === '#' || raw[i] === '\r') continue; // blank / comment-only line
      const cur = indents[indents.length - 1];
      if (width > cur) {
        indents.push(width);
        toks.push(mk('op', '<indent>', lineNo, 1, lineStart, lineStart + i));
      } else if (width < cur) {
        while (indents[indents.length - 1] > width) {
          indents.pop();
          toks.push(mk('op', '<dedent>', lineNo, 1, lineStart, lineStart + i));
        }
        if (indents[indents.length - 1] !== width) {
          syntaxErr('IndentationError: unindent does not match any outer indentation level', { line: lineNo, col: 1, endCol: width + 1 }, 'Line this statement up exactly with the block it belongs to (use 4 spaces per level).');
        }
      }
    }
    while (i < raw.length) {
      const ch = raw[i];
      if (ch === ' ' || ch === '\t' || ch === '\r') {
        i++;
        continue;
      }
      if (ch === '#') break;
      const col = i + 1;
      const start = lineStart + i;
      // numbers
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(raw[i + 1] ?? ''))) {
        let j = i;
        while (j < raw.length && /[0-9_]/.test(raw[j])) j++;
        let isFloat = false;
        if (raw[j] === '.' && /[0-9]/.test(raw[j + 1] ?? '')) {
          isFloat = true;
          j++;
          while (j < raw.length && /[0-9_]/.test(raw[j])) j++;
        } else if (raw[j] === '.' && !/[A-Za-z_]/.test(raw[j + 1] ?? '')) {
          isFloat = true;
          j++;
        }
        if (/[eE]/.test(raw[j] ?? '') && /[-+0-9]/.test(raw[j + 1] ?? '')) {
          isFloat = true;
          j += 2;
          while (j < raw.length && /[0-9]/.test(raw[j])) j++;
        }
        toks.push(mk('num', raw.slice(i, j).replace(/_/g, ''), lineNo, col, start, lineStart + j, { isFloat }));
        i = j;
        continue;
      }
      // strings (with optional f / r prefix)
      const pre = /^([fFrRbB]{0,2})(['"])/.exec(raw.slice(i));
      if (pre && (pre[1] === '' || /[fFrR]/.test(pre[1]))) {
        const isF = /[fF]/.test(pre[1]);
        const isRaw = /[rR]/.test(pre[1]);
        const q = pre[2];
        let j = i + pre[1].length;
        const triple = raw.slice(j, j + 3) === q.repeat(3);
        if (triple) syntaxErr('Triple-quoted strings are not supported yet', { line: lineNo, col }, 'Use a normal "..." string, or a # comment for notes.');
        j++;
        let val = '';
        let closed = false;
        while (j < raw.length) {
          const c = raw[j];
          if (c === '\\' && !isRaw) {
            const n = raw[j + 1];
            val += n === 'n' ? '\n' : n === 't' ? '\t' : n === '0' ? '\0' : n ?? '';
            j += 2;
            continue;
          }
          if (c === q) {
            closed = true;
            j++;
            break;
          }
          val += c;
          j++;
        }
        if (!closed) syntaxErr('SyntaxError: unterminated string literal', { line: lineNo, col, endCol: raw.length + 1 }, `Close the text with a matching ${q}.`);
        toks.push(mk('str', val, lineNo, col, start, lineStart + j, { fstr: isF }));
        i = j;
        continue;
      }
      if (/[A-Za-z_]/.test(ch)) {
        let j = i;
        while (j < raw.length && /[A-Za-z0-9_]/.test(raw[j])) j++;
        toks.push(mk('id', raw.slice(i, j), lineNo, col, start, lineStart + j));
        i = j;
        continue;
      }
      const op = OPS.find((o) => raw.startsWith(o, i));
      if (!op) syntaxErr(`SyntaxError: invalid character '${ch}'`, { line: lineNo, col });
      if ('([{'.includes(op)) depth++;
      if (')]}'.includes(op)) depth = Math.max(0, depth - 1);
      toks.push(mk('op', op, lineNo, col, start, start + op.length));
      i += op.length;
    }
    if (depth === 0 && toks.length && toks[toks.length - 1].v !== '<newline>' && toks[toks.length - 1].v !== '<indent>' && toks[toks.length - 1].v !== '<dedent>') {
      toks.push(mk('op', '<newline>', lineNo, raw.length + 1, lineStart + raw.length, lineStart + raw.length));
    }
  }
  const lastLine = lines.length;
  if (depth > 0) {
    const open = [...toks].reverse().find((t) => '([{'.includes(t.v) && t.t === 'op');
    syntaxErr(`SyntaxError: '${open?.v ?? '('}' was never closed`, open ?? { line: lastLine, col: 1 }, 'Add the matching closing bracket.');
  }
  while (indents.length > 1) {
    indents.pop();
    toks.push(mk('op', '<dedent>', lastLine + 1, 1, src.length, src.length));
  }
  toks.push(mk('eof', '', lastLine + 1, 1, src.length, src.length));
  return toks;
}

export function parsePython(src: string): Program {
  return new PyParser(lexPython(src), src).parseModule();
}

class PyParser {
  pos = 0;
  constructor(
    private toks: PTok[],
    private src: string,
  ) {}

  peek(k = 0) {
    return this.toks[Math.min(this.pos + k, this.toks.length - 1)];
  }
  next() {
    const t = this.toks[this.pos];
    if (this.pos < this.toks.length - 1) this.pos++;
    return t;
  }
  prev() {
    return this.toks[Math.max(0, this.pos - 1)];
  }
  is(v: string, k = 0) {
    const t = this.peek(k);
    return (t.t === 'op' || t.t === 'id') && t.v === v;
  }
  accept(v: string) {
    if (this.is(v)) {
      this.next();
      return true;
    }
    return false;
  }
  describe(t: PTok) {
    if (t.t === 'eof') return 'the end of the code';
    if (t.v === '<newline>') return 'the end of the line';
    if (t.v === '<indent>') return 'an indented block';
    if (t.v === '<dedent>') return 'the end of the block';
    return `'${t.v}'`;
  }
  expect(v: string, ctx?: string, hint?: string): PTok {
    if (this.is(v)) return this.next();
    const t = this.peek();
    if (v === ':' && ctx) {
      const p = this.prev();
      syntaxErr(`SyntaxError: expected ':' ${ctx}`, { line: p.line, col: p.endCol, endCol: p.endCol + 1 }, hint ?? `Every ${ctx.replace(/^after (the )?/, '')} line must end with a colon ':'.`);
    }
    syntaxErr(`SyntaxError: expected '${v}'${ctx ? ' ' + ctx : ''} but found ${this.describe(t)}`, t, hint);
  }
  locFrom(t: { line: number; col: number; start: number }): Loc {
    const p = this.prev();
    return { line: t.line, col: t.col, start: t.start, endLine: p.endLine, endCol: p.endCol, end: Math.max(p.end, t.start) };
  }
  text(n: { loc: Loc }) {
    return this.src.slice(n.loc.start, n.loc.end);
  }

  // ------------------------------------------------------------ module / statements
  parseModule(): Program {
    const funcs: FuncDecl[] = [];
    const body: Stmt[] = [];
    while (this.peek().t !== 'eof') {
      if (this.accept('<newline>')) continue;
      if (this.is('def')) funcs.push(this.parseDef());
      else body.push(...this.parseStatement(funcs));
    }
    const first = this.toks[0];
    const loc: Loc = { line: 1, col: 1, start: 0, endLine: this.prev().line, endCol: 1, end: this.src.length };
    const user = funcs.find((f) => f.name === 'main' && false);
    void user;
    funcs.push({ kind: 'Func', ret: { name: 'void' }, name: '<module>', params: [], body: { kind: 'Block', body, loc }, loc: { ...loc, line: first?.line ?? 1 } });
    return { funcs, globals: [], includes: [], src: this.src, lang: 'python' };
  }

  parseDef(): FuncDecl {
    const start = this.next(); // def
    const nameTok = this.next();
    if (nameTok.t !== 'id') syntaxErr('SyntaxError: expected a function name after def', nameTok);
    this.expect('(', `after def ${nameTok.v}`, `Write: def ${nameTok.v}(a, b):`);
    const params: Param[] = [];
    if (!this.is(')')) {
      do {
        if (this.is(')')) break;
        const p = this.next();
        if (p.t !== 'id') syntaxErr(`SyntaxError: expected a parameter name but found ${this.describe(p)}`, p);
        if (this.accept(':')) this.parseTernary(); // type annotation, ignored
        if (this.is('=')) syntaxErr('Default parameter values are not supported yet', this.peek(), 'Pass every argument explicitly when calling the function.', 'unsupported');
        params.push({ type: DYN, name: p.v, isArray: false, loc: this.locFrom(p) });
      } while (this.accept(','));
    }
    this.expect(')', `to close the parameters of ${nameTok.v}`);
    if (this.accept('->')) this.parseTernary();
    this.expect(':', `after the def ${nameTok.v}(...) line`);
    const body = this.parseSuite('def');
    return { kind: 'Func', ret: DYN, name: nameTok.v, params, body, loc: { ...this.locFrom(start), line: nameTok.line } };
  }

  /** block after ':' — either an indented block, or a simple statement on the same line */
  parseSuite(what: string, funcs?: FuncDecl[]): Stmt & { kind: 'Block' } {
    const start = this.peek();
    const body: Stmt[] = [];
    if (this.accept('<newline>')) {
      if (!this.is('<indent>')) {
        const t = this.peek();
        syntaxErr(`IndentationError: expected an indented block after '${what}' on line ${this.prev().line}`, t, `Indent the body of the ${what} with 4 spaces.`);
      }
      this.next();
      while (!this.is('<dedent>') && this.peek().t !== 'eof') {
        if (this.accept('<newline>')) continue;
        if (this.is('def')) {
          if (!funcs) syntaxErr('Functions defined inside other functions or blocks are not supported', this.peek(), 'Define every function at the top level (no indentation).', 'unsupported');
          funcs.push(this.parseDef());
          continue;
        }
        body.push(...this.parseStatement(funcs));
      }
      this.accept('<dedent>');
    } else {
      body.push(...this.parseSimpleLine());
    }
    return { kind: 'Block', body, loc: this.locFrom(start) };
  }

  parseStatement(funcs?: FuncDecl[]): Stmt[] {
    const t = this.peek();
    if (t.v === '<indent>') {
      const n = this.peek(1);
      syntaxErr('IndentationError: unexpected indent', { line: n.line, col: 1, endCol: n.col }, 'This line is indented more than the line before it, but the line before does not end with ":". Remove the extra spaces.');
    }
    if (t.t === 'id' && UNSUPPORTED[t.v]) syntaxErr(`'${t.v}' is not supported yet`, t, UNSUPPORTED[t.v], 'unsupported');
    if (t.t === 'id') {
      switch (t.v) {
        case 'if':
          return [this.parseIf()];
        case 'while': {
          this.next();
          const test = this.parseTernary();
          const headerEnd = this.prev().end;
          this.expect(':', 'after the while condition');
          const body = this.parseSuite('while', funcs);
          if (this.is('else')) syntaxErr('while ... else is not supported', this.peek(), undefined, 'unsupported');
          return [{ kind: 'While', test, body, loc: this.locFrom(t), headerEnd }];
        }
        case 'for':
          return [this.parseFor(funcs)];
        case 'elif':
        case 'else':
          syntaxErr(`SyntaxError: '${t.v}' without a matching 'if'`, t, `'${t.v}' must be at the same indentation as its if, right after the if block.`);
      }
    }
    return this.parseSimpleLine();
  }

  parseIf(): Stmt {
    const t = this.next(); // if / elif
    const test = this.parseTernary();
    this.expect(':', `after the ${t.v} condition`);
    const cons = this.parseSuite(t.v);
    let alt: Stmt | undefined;
    if (this.is('elif')) alt = this.parseIf();
    else if (this.is('else')) {
      this.next();
      this.expect(':', "after 'else'");
      alt = this.parseSuite('else');
    }
    return { kind: 'If', test, cons, alt, loc: this.locFrom(t) };
  }

  parseFor(funcs?: FuncDecl[]): Stmt {
    const t = this.next(); // for
    const v = this.next();
    if (v.t !== 'id') syntaxErr(`SyntaxError: expected a loop variable after 'for' but found ${this.describe(v)}`, v);
    if (this.is(',')) syntaxErr('Unpacking several loop variables (for a, b in ...) is not supported yet', this.peek(), 'Loop over indexes instead: for i in range(len(a)):', 'unsupported');
    if (!this.is('in')) syntaxErr(`SyntaxError: expected 'in' after 'for ${v.v}'`, this.peek(), `Write: for ${v.v} in range(n):`);
    this.next();
    const iter = this.parseTernary();
    const headerEnd = this.prev().end;
    this.expect(':', 'after the for header');
    const body = this.parseSuite('for', funcs);
    const loc = this.locFrom(t);
    // for i in range(a, b, step) with a constant step → a counting loop (shows pointers, loop variable, condition)
    if (iter.kind === 'Call' && iter.name === 'range' && iter.args.length >= 1 && iter.args.length <= 3 && !iter.kwargs) {
      const A = iter.args;
      const stepE = A[2];
      const stepVal = !stepE ? 1 : stepE.kind === 'Num' ? stepE.value : stepE.kind === 'Unary' && stepE.op === '-' && stepE.arg.kind === 'Num' ? -stepE.arg.value : null;
      if (stepVal !== null && stepVal !== 0) {
        const startE: Expr = A.length === 1 ? { kind: 'Num', value: 0, isFloat: false, loc: iter.loc } : A[0];
        const stopE = A.length === 1 ? A[0] : A[1];
        const id: Expr = { kind: 'Ident', name: v.v, loc: { ...this.tokLoc(v) } };
        const startText = A.length === 1 ? '0' : this.text(A[0]);
        const stopText = this.text(stopE);
        const init: Stmt = {
          kind: 'ExprStmt',
          expr: { kind: 'Assign', op: '=', target: id, value: startE, loc: iter.loc, label: `${v.v} = ${startText}` } as Expr,
          loc: iter.loc,
        };
        const op = stepVal > 0 ? '<' : '>';
        const test = { kind: 'Binary', op, l: id, r: stopE, loc: iter.loc, label: `${v.v} ${op} ${stopText}` } as Expr;
        const update = {
          kind: 'Assign',
          op: stepVal > 0 ? '+=' : '-=',
          target: id,
          value: { kind: 'Num', value: Math.abs(stepVal), isFloat: false, loc: iter.loc },
          loc: iter.loc,
          label: `${v.v} ${stepVal > 0 ? '+=' : '-='} ${Math.abs(stepVal)}`,
        } as Expr;
        return { kind: 'For', init, test, update, body, loc, headerEnd };
      }
    }
    return { kind: 'ForRange', varType: DYN, name: v.v, iter, body, loc, headerEnd };
  }

  tokLoc(t: PTok): Loc {
    return { line: t.line, col: t.col, endLine: t.endLine, endCol: t.endCol, start: t.start, end: t.end };
  }

  /** one or more simple statements separated by ';', ending at a newline */
  parseSimpleLine(): Stmt[] {
    const out: Stmt[] = [];
    do {
      if (this.is('<newline>')) break;
      out.push(this.parseSimple());
    } while (this.accept(';'));
    if (this.peek().t !== 'eof' && !this.is('<dedent>')) {
      if (!this.is('<newline>')) {
        const t = this.peek();
        const p = this.prev();
        if (t.v === '{') syntaxErr("SyntaxError: Python does not use { } for blocks", t, 'End the line with ":" and indent the block body instead.');
        if (t.t === 'id' && p.line === t.line) syntaxErr(`SyntaxError: invalid syntax — unexpected ${this.describe(t)}`, t, `Did you forget an operator or a comma before '${t.v}'? Or is a ':' missing on the previous part?`);
        syntaxErr(`SyntaxError: invalid syntax — unexpected ${this.describe(t)}`, t);
      }
      this.next();
    }
    return out;
  }

  parseSimple(): Stmt {
    const t = this.peek();
    if (t.t === 'id') {
      if (UNSUPPORTED[t.v]) syntaxErr(`'${t.v}' is not supported yet`, t, UNSUPPORTED[t.v], 'unsupported');
      switch (t.v) {
        case 'pass':
          this.next();
          return { kind: 'Empty', loc: this.locFrom(t) };
        case 'break':
          this.next();
          return { kind: 'Break', loc: this.locFrom(t) };
        case 'continue':
          this.next();
          return { kind: 'Continue', loc: this.locFrom(t) };
        case 'return': {
          this.next();
          if (this.is('<newline>') || this.is(';') || this.peek().t === 'eof' || this.is('<dedent>')) return { kind: 'Return', loc: this.locFrom(t) };
          const value = this.parseTestList();
          return { kind: 'Return', value, loc: this.locFrom(t) };
        }
        case 'global': {
          this.next();
          const names: string[] = [];
          do names.push(this.next().v);
          while (this.accept(','));
          return { kind: 'Global', names, loc: this.locFrom(t) };
        }
        case 'import':
        case 'from': {
          while (!this.is('<newline>') && this.peek().t !== 'eof') this.next();
          return { kind: 'Empty', loc: this.locFrom(t) };
        }
        case 'def':
          syntaxErr('Functions defined inside other functions or blocks are not supported', t, 'Define every function at the top level (no indentation).', 'unsupported');
      }
    }
    const lhs = this.parseTestList(true);
    if (this.is('+') && this.is('+', 1)) syntaxErr("SyntaxError: Python has no '++' operator", this.peek(), `Write ${this.text(lhs)} += 1`);
    if (this.is('++') || this.is('--')) syntaxErr(`SyntaxError: Python has no '${this.peek().v}' operator`, this.peek(), `Write ${this.text(lhs)} ${this.peek().v[0]}= 1`);
    if (this.is(':') && lhs.kind === 'Ident') {
      // annotated assignment: x: int = 5
      this.next();
      this.parseTernary();
    }
    if (this.is('=')) {
      this.next();
      let value = this.parseTestList();
      if (this.is('=')) {
        // chained assignment a = b = 0
        const targets: Expr[] = [lhs, value];
        while (this.accept('=')) targets.push(this.parseTestList());
        value = targets.pop()!;
        const body: Stmt[] = targets.reverse().map((tg) => ({ kind: 'ExprStmt', expr: this.mkAssign(tg, value, t), loc: this.locFrom(t) }) as Stmt);
        return { kind: 'Block', body, loc: this.locFrom(t) };
      }
      return { kind: 'ExprStmt', expr: this.mkAssign(lhs, value, t), loc: this.locFrom(t) };
    }
    const aug = ['+=', '-=', '*=', '/=', '//=', '%=', '**='];
    if (this.peek().t === 'op' && aug.includes(this.peek().v)) {
      const op = this.next().v;
      this.checkTarget(lhs);
      const value = this.parseTernary();
      return { kind: 'ExprStmt', expr: { kind: 'Assign', op, target: lhs, value, loc: this.locFrom(t) }, loc: this.locFrom(t) };
    }
    if (lhs.kind === 'Binary' && lhs.op === '==' && this.is('<newline>')) {
      // `x == 5` as a statement is almost always a typo for `x = 5`
      return { kind: 'ExprStmt', expr: lhs, loc: this.locFrom(t) };
    }
    return { kind: 'ExprStmt', expr: lhs, loc: this.locFrom(t) };
  }

  checkTarget(e: Expr) {
    if (e.kind === 'Ident' || e.kind === 'Index') return;
    if (e.kind === 'Call') syntaxErr(`SyntaxError: cannot assign to a function call`, { line: e.loc.line, col: e.loc.col, endCol: e.loc.endCol }, 'The left side of = must be a variable or a list element. Did you mean == (comparison)?');
    syntaxErr(`SyntaxError: cannot assign to \`${this.text(e)}\``, { line: e.loc.line, col: e.loc.col, endCol: e.loc.endCol }, 'The left side of = must be a variable name or a list element like a[i]. Did you mean == ?');
  }

  mkAssign(target: Expr, value: Expr, t: PTok): Expr {
    if (target.kind === 'InitList') {
      target.items.forEach((x) => this.checkTarget(x));
      const values = value.kind === 'InitList' && (value as { tuple?: boolean }).tuple ? value.items : [value];
      if (values.length > 1 && values.length !== target.items.length) {
        syntaxErr(`ValueError: ${target.items.length} variables but ${values.length} values`, t, 'Both sides of the = need the same number of items.');
      }
      return { kind: 'TupleAssign', targets: target.items, values, loc: this.locFrom(t) };
    }
    this.checkTarget(target);
    return { kind: 'Assign', op: '=', target, value, loc: this.locFrom(t) };
  }

  // ------------------------------------------------------------ expressions
  /** a, b, c → a tuple (represented as a list) */
  parseTestList(allowTarget = false): Expr {
    const start = this.peek();
    const first = this.parseTernary();
    if (!this.is(',')) return first;
    const items = [first];
    while (this.accept(',')) {
      if (this.is('=') || this.is('<newline>') || this.is(')')) break;
      items.push(this.parseTernary());
    }
    void allowTarget;
    return { kind: 'InitList', items, loc: this.locFrom(start), tuple: true } as Expr;
  }

  parseTernary(): Expr {
    const start = this.peek();
    const e = this.parseOr();
    if (this.is('if') && !this.atLineStartOf(this.peek())) {
      this.next();
      const test = this.parseOr();
      this.expect('else', 'in the conditional expression', 'Write: a if condition else b');
      const alt = this.parseTernary();
      return { kind: 'Cond', test, cons: e, alt, loc: this.locFrom(start) };
    }
    return e;
  }
  atLineStartOf(_t: PTok) {
    return false;
  }

  parseOr(): Expr {
    const start = this.peek();
    let l = this.parseAnd();
    while (this.is('or') || this.is('||')) {
      if (this.is('||')) syntaxErr("SyntaxError: Python uses 'or', not '||'", this.peek(), 'Write: a or b');
      this.next();
      const r = this.parseAnd();
      l = { kind: 'Binary', op: '||', l, r, loc: this.locFrom(start) };
    }
    return l;
  }
  parseAnd(): Expr {
    const start = this.peek();
    let l = this.parseNot();
    while (this.is('and') || this.is('&&')) {
      if (this.is('&&')) syntaxErr("SyntaxError: Python uses 'and', not '&&'", this.peek(), 'Write: a and b');
      this.next();
      const r = this.parseNot();
      l = { kind: 'Binary', op: '&&', l, r, loc: this.locFrom(start) };
    }
    return l;
  }
  parseNot(): Expr {
    const t = this.peek();
    if (this.is('!') ) syntaxErr("SyntaxError: Python uses 'not', not '!'", t, 'Write: not condition');
    if (this.is('not')) {
      this.next();
      const arg = this.parseNot();
      return { kind: 'Unary', op: '!', arg, loc: this.locFrom(t) };
    }
    return this.parseComparison();
  }
  parseComparison(): Expr {
    const start = this.peek();
    const first = this.parseBitOr();
    const parts: Expr[] = [];
    let prev = first;
    for (;;) {
      let op: string | null = null;
      const t = this.peek();
      if (t.t === 'op' && ['<', '>', '<=', '>=', '==', '!='].includes(t.v)) op = this.next().v;
      else if (this.is('in')) {
        this.next();
        op = 'in';
      } else if (this.is('not') && this.is('in', 1)) {
        this.pos += 2;
        op = 'not in';
      } else if (this.is('is')) {
        this.next();
        op = this.accept('not') ? '!=' : '==';
      }
      if (!op) break;
      if (this.is('=') ) syntaxErr(`SyntaxError: invalid syntax '${op}='`, this.peek());
      const r = this.parseBitOr();
      parts.push({ kind: 'Binary', op, l: prev, r, loc: { ...this.locFrom(start), start: prev.loc.start, col: prev.loc.col, line: prev.loc.line } });
      prev = r;
    }
    if (this.is('=') && !this.is('=', 1) && parts.length === 0) {
      // handled by the statement parser (assignment)
    }
    if (!parts.length) return first;
    // chained comparison a < b < c → (a < b) and (b < c)
    return parts.reduce((acc, p) => ({ kind: 'Binary', op: '&&', l: acc, r: p, loc: this.locFrom(start) }) as Expr);
  }
  parseBitOr(): Expr {
    return this.binLevel(['|', '^', '&'], () => this.parseShift());
  }
  parseShift(): Expr {
    return this.binLevel(['<<', '>>'], () => this.parseArith());
  }
  parseArith(): Expr {
    return this.binLevel(['+', '-'], () => this.parseTerm());
  }
  parseTerm(): Expr {
    return this.binLevel(['*', '/', '//', '%'], () => this.parseFactor());
  }
  binLevel(ops: string[], sub: () => Expr): Expr {
    const start = this.peek();
    let l = sub();
    while (this.peek().t === 'op' && ops.includes(this.peek().v)) {
      if (this.is('+') && this.is('+', 1)) break;
      const op = this.next().v;
      if (this.is('<newline>') || this.peek().t === 'eof') syntaxErr(`SyntaxError: the expression ends after '${op}'`, this.prev(), 'Something is missing after the operator.');
      const r = sub();
      l = { kind: 'Binary', op, l, r, loc: this.locFrom(start) };
    }
    return l;
  }
  parseFactor(): Expr {
    const t = this.peek();
    if (this.is('-') || this.is('+') || this.is('~')) {
      this.next();
      const arg = this.parseFactor();
      if (t.v === '-' && arg.kind === 'Num') return { ...arg, value: -arg.value, loc: this.locFrom(t) };
      return { kind: 'Unary', op: t.v, arg, loc: this.locFrom(t) };
    }
    if (this.is('++') || this.is('--')) syntaxErr(`SyntaxError: Python has no '${t.v}' operator`, t, `Use x ${t.v[0]}= 1`);
    return this.parsePower();
  }
  parsePower(): Expr {
    const start = this.peek();
    const base = this.parsePostfix();
    if (this.is('**')) {
      this.next();
      const exp = this.parseFactor();
      return { kind: 'Binary', op: '**', l: base, r: exp, loc: this.locFrom(start) };
    }
    return base;
  }

  parseArgs(close: string): { args: Expr[]; kwargs?: Record<string, Expr> } {
    const args: Expr[] = [];
    let kwargs: Record<string, Expr> | undefined;
    if (!this.is(close)) {
      do {
        if (this.is(close)) break;
        if (this.peek().t === 'id' && this.is('=', 1)) {
          const k = this.next().v;
          this.next();
          (kwargs ??= {})[k] = this.parseTernary();
        } else {
          if (this.is('*')) syntaxErr('Argument unpacking (*args) is not supported yet', this.peek(), undefined, 'unsupported');
          const a = this.parseTernary();
          if (this.is('for')) args.push(this.parseCompTail(a, this.peek()));
          else args.push(a);
        }
      } while (this.accept(','));
    }
    this.expect(close, 'to close the argument list');
    return { args, kwargs };
  }

  parsePostfix(): Expr {
    const start = this.peek();
    let e = this.parseAtom();
    for (;;) {
      if (this.is('(')) {
        this.next();
        const { args, kwargs } = this.parseArgs(')');
        if (e.kind === 'Ident') {
          e = { kind: 'Call', name: e.name, args, kwargs, loc: this.locFrom(start), nameLoc: e.loc };
        } else if (e.kind === 'Method' && (e as { pending?: boolean }).pending) {
          e = { kind: 'Method', obj: e.obj, name: e.name, args, kwargs, loc: this.locFrom(start) };
        } else syntaxErr(`TypeError: \`${this.text(e)}\` cannot be called like a function`, start);
      } else if (this.is('[')) {
        this.next();
        e = this.parseSubscript(e, start);
      } else if (this.is('.')) {
        this.next();
        const name = this.next();
        if (name.t !== 'id') syntaxErr('SyntaxError: expected a name after "."', name);
        if (!this.is('(')) syntaxErr(`Attribute '.${name.v}' is not supported`, name, `Only method calls such as ${this.text(e)}.${name.v}() are supported.`, 'unsupported');
        e = { kind: 'Method', obj: e, name: name.v, args: [], loc: this.locFrom(start), pending: true } as Expr;
      } else break;
    }
    return e;
  }

  parseSubscript(obj: Expr, start: PTok): Expr {
    const none = (): Expr => ({ kind: 'Ident', name: 'None', loc: this.tokLoc(this.peek()) });
    let a: Expr | null = null;
    if (!this.is(':')) a = this.parseTernary();
    if (this.is(':')) {
      // slice a[lo:hi:step]
      this.next();
      let b: Expr | null = null;
      let c: Expr | null = null;
      if (!this.is(']') && !this.is(':')) b = this.parseTernary();
      if (this.accept(':') && !this.is(']')) c = this.parseTernary();
      this.expect(']', 'to close the slice');
      return { kind: 'Method', obj, name: '__slice', args: [a ?? none(), b ?? none(), c ?? none()], loc: this.locFrom(start) };
    }
    if (this.is(',')) syntaxErr('Indexing with a comma (a[i, j]) is not supported — use a[i][j]', this.peek(), undefined, 'unsupported');
    this.expect(']', 'to close the index', 'Every [ needs a matching ].');
    return { kind: 'Index', obj, index: a!, loc: this.locFrom(start) };
  }

  parseCompTail(elt: Expr, start: PTok): Expr {
    this.expect('for');
    const v = this.next();
    if (v.t !== 'id') syntaxErr('SyntaxError: expected a variable name after for', v);
    if (this.is(',')) syntaxErr('Unpacking in a comprehension is not supported yet', this.peek(), undefined, 'unsupported');
    this.expect('in', 'in the comprehension');
    const iter = this.parseOr();
    let cond: Expr | undefined;
    if (this.accept('if')) cond = this.parseOr();
    if (this.is('for')) syntaxErr('Nested comprehensions are not supported yet', this.peek(), 'Use a normal for loop with append().', 'unsupported');
    return { kind: 'ListComp', elt, varName: v.v, iter, cond, loc: this.locFrom(start) };
  }

  parseAtom(): Expr {
    const t = this.peek();
    switch (t.t) {
      case 'num':
        this.next();
        return { kind: 'Num', value: Number(t.v), isFloat: !!t.isFloat, loc: this.locFrom(t) };
      case 'str': {
        this.next();
        let e = t.fstr ? this.fstring(t) : ({ kind: 'Str', value: t.v, loc: this.locFrom(t) } as Expr);
        while (this.peek().t === 'str') {
          const n = this.next() as PTok;
          const r = n.fstr ? this.fstring(n) : ({ kind: 'Str', value: n.v, loc: this.locFrom(n) } as Expr);
          e = { kind: 'Binary', op: '+', l: e, r, loc: this.locFrom(t) };
        }
        return e;
      }
      case 'eof':
        syntaxErr('SyntaxError: the code ended unexpectedly', this.prev());
    }
    if (t.v === '<newline>') syntaxErr('SyntaxError: the line ends too early — a value is missing', t);
    if (t.v === '<indent>') syntaxErr('IndentationError: unexpected indent', t);
    if (this.is('(')) {
      this.next();
      if (this.accept(')')) return { kind: 'InitList', items: [], loc: this.locFrom(t), tuple: true } as Expr;
      const first = this.parseTernary();
      if (this.is('for')) {
        syntaxErr('Generator expressions are not supported — use a list comprehension [ ... ]', this.peek(), undefined, 'unsupported');
      }
      if (this.is(',')) {
        const items = [first];
        while (this.accept(',')) {
          if (this.is(')')) break;
          items.push(this.parseTernary());
        }
        this.expect(')', 'to close the tuple');
        return { kind: 'InitList', items, loc: this.locFrom(t), tuple: true } as Expr;
      }
      this.expect(')', 'to close the parenthesis');
      return first;
    }
    if (this.is('[')) {
      this.next();
      const items: Expr[] = [];
      if (!this.is(']')) {
        const first = this.parseTernary();
        if (this.is('for')) {
          const lc = this.parseCompTail(first, t);
          this.expect(']', 'to close the list comprehension');
          return { ...lc, loc: this.locFrom(t) };
        }
        items.push(first);
        while (this.accept(',')) {
          if (this.is(']')) break;
          items.push(this.parseTernary());
        }
      }
      this.expect(']', 'to close the list', 'Every [ needs a matching ].');
      return { kind: 'InitList', items, loc: this.locFrom(t) };
    }
    if (this.is('{')) syntaxErr('Dictionaries and sets are not supported yet', t, 'Use a list (for counting letters: counts = [0] * 26).', 'unsupported');
    if (t.t === 'id') {
      if (UNSUPPORTED[t.v]) syntaxErr(`'${t.v}' is not supported yet`, t, UNSUPPORTED[t.v], 'unsupported');
      this.next();
      if (t.v === 'True' || t.v === 'False') return { kind: 'Bool', value: t.v === 'True', loc: this.locFrom(t) };
      if (t.v === 'true' || t.v === 'false') syntaxErr(`NameError: name '${t.v}' is not defined`, t, `In Python booleans are capitalized: ${t.v === 'true' ? 'True' : 'False'}`);
      if (t.v === 'null' || t.v === 'NULL') syntaxErr(`NameError: name '${t.v}' is not defined`, t, 'Python uses None for "no value".');
      if (t.v === '__name__') return { kind: 'Str', value: '__main__', loc: this.locFrom(t) };
      if (['and', 'or', 'not', 'in', 'is', 'else', 'elif'].includes(t.v)) syntaxErr(`SyntaxError: unexpected keyword '${t.v}'`, t, 'A value is missing here.');
      return { kind: 'Ident', name: t.v, loc: this.locFrom(t) };
    }
    if (t.v === ')' || t.v === ']') syntaxErr(`SyntaxError: unmatched '${t.v}'`, t, `There is an extra '${t.v}' or something is missing before it.`);
    if (t.v === ':') syntaxErr("SyntaxError: unexpected ':'", t);
    if (t.v === '=') syntaxErr("SyntaxError: unexpected '='", t, "Did you mean '==' (comparison)?");
    syntaxErr(`SyntaxError: invalid syntax — unexpected ${this.describe(t)}`, t);
  }

  /** f"text {expr} more {x:.2f}" → "text " + str(expr) + " more " + format(x, ".2f") */
  fstring(t: PTok): Expr {
    const loc = this.tokLoc(t);
    const parts: Expr[] = [];
    const s = t.v;
    let i = 0;
    let lit = '';
    while (i < s.length) {
      if (s[i] === '{' && s[i + 1] === '{') {
        lit += '{';
        i += 2;
        continue;
      }
      if (s[i] === '}' && s[i + 1] === '}') {
        lit += '}';
        i += 2;
        continue;
      }
      if (s[i] === '{') {
        if (lit) parts.push({ kind: 'Str', value: lit, loc });
        lit = '';
        let j = i + 1;
        let d = 0;
        while (j < s.length && !(s[j] === '}' && d === 0)) {
          if ('([{'.includes(s[j])) d++;
          if (')]}'.includes(s[j])) d--;
          j++;
        }
        if (j >= s.length) syntaxErr("SyntaxError: f-string: expecting '}'", t);
        let inner = s.slice(i + 1, j);
        let spec: string | undefined;
        const colon = inner.search(/:(?![^[]*\])(?![^(]*\))/);
        if (colon >= 0) {
          spec = inner.slice(colon + 1);
          inner = inner.slice(0, colon);
        }
        const sub = new PyParser(lexPython(inner).map((tk) => ({ ...tk, line: t.line, col: t.col, endLine: t.endLine, endCol: t.endCol })), inner);
        const ex = sub.parseTernary();
        const fixLoc = (e: Expr): Expr => ({ ...e, label: inner.trim() }) as Expr;
        parts.push({
          kind: 'Call',
          name: spec ? '__format' : 'str',
          args: spec ? [fixLoc(ex), { kind: 'Str', value: spec, loc }] : [fixLoc(ex)],
          loc,
          nameLoc: loc,
          label: `{${inner.trim()}}`,
        });
        i = j + 1;
        continue;
      }
      lit += s[i++];
    }
    if (lit || !parts.length) parts.push({ kind: 'Str', value: lit, loc });
    let e = parts[0];
    if (e.kind === 'Str' && parts.length === 1) return { ...e, loc };
    if (e.kind === 'Str') e = { kind: 'Call', name: 'str', args: [e], loc, nameLoc: loc };
    for (const p of parts.slice(1)) e = { kind: 'Binary', op: '+', l: e, r: p, loc, label: undefined } as Expr;
    return { ...e, label: `f"${s}"` } as Expr;
  }
}
