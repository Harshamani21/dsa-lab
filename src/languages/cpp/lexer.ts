/*
 * WHAT THIS FILE DOES
 *   The lexer (tokenizer) for C, C++ and Java: it cuts the source text into tokens
 *   such as numbers, names, strings and operators.
 *
 * HOW IT WORKS
 *   - Skips spaces and comments, remembers #include lines, and applies simple
 *     #define replacements.
 *   - Reads numbers, 'c' characters and "strings" (with escapes like \n), and picks
 *     the longest matching operator (so ">=" is one token, not ">" and "=").
 *   - Every token keeps its line and column so errors can point at the exact spot.
 *   - Problems such as an unclosed string become a CompileError with a hint.
 */
import type { Diagnostic } from '../../engine/types';

export type TokType = 'num' | 'str' | 'char' | 'id' | 'op' | 'eof';

export interface Token {
  t: TokType;
  v: string;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  start: number;
  end: number;
  isFloat?: boolean;
}

export class CompileError extends Error {
  diag: Diagnostic;
  constructor(diag: Diagnostic) {
    super(diag.title);
    this.diag = diag;
  }
}

const OPS = [
  '<<=', '>>=', '...',
  '->', '++', '--', '<<', '>>', '<=', '>=', '==', '!=', '&&', '||', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '::',
  '+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '~', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}',
];

export interface LexResult {
  tokens: Token[];
  includes: string[];
}

export function lex(src: string): LexResult {
  const tokens: Token[] = [];
  const includes: string[] = [];
  const defines = new Map<string, Token[]>();
  let i = 0;
  let line = 1;
  let col = 1;
  let atLineStart = true;

  const adv = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === '\n') {
        line++;
        col = 1;
        atLineStart = true;
      } else {
        col++;
      }
      i++;
    }
  };

  const err = (title: string, l: number, c: number, hint?: string): never => {
    throw new CompileError({ severity: 'error', category: 'syntax', title, line: l, col: c, endCol: c + 1, hint });
  };

  const readEscape = (): string => {
    // assumes src[i] === '\\'
    adv();
    const ch = src[i];
    adv();
    switch (ch) {
      case 'n': return '\n';
      case 't': return '\t';
      case '0': return '\0';
      case '\\': return '\\';
      case "'": return "'";
      case '"': return '"';
      case 'r': return '\r';
      default: return ch ?? '';
    }
  };

  while (i < src.length) {
    const ch = src[i];
    if (ch === '\n') {
      adv();
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      adv();
      continue;
    }
    // comments
    if (ch === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') adv();
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      const sl = line, sc = col;
      adv(2);
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) adv();
      if (i >= src.length) err('Comment is never closed', sl, sc, 'A block comment that starts with /* must end with */.');
      adv(2);
      continue;
    }
    // preprocessor
    if (ch === '#' && atLineStart) {
      const sl = line;
      let text = '';
      while (i < src.length && src[i] !== '\n') {
        text += src[i];
        adv();
      }
      const inc = text.match(/^#\s*include\s*[<"]([^>"]+)[>"]/);
      if (inc) includes.push(inc[1]);
      const def = text.match(/^#\s*define\s+([A-Za-z_]\w*)\s+(.+)$/);
      if (def) {
        const sub = lex(def[2]).tokens.filter((t) => t.t !== 'eof');
        sub.forEach((t) => {
          t.line = sl;
          t.endLine = sl;
        });
        defines.set(def[1], sub);
      }
      continue;
    }
    atLineStart = false;
    if (ch === '@') {
      // Java annotations such as @Override are ignored
      adv();
      while (/[A-Za-z0-9_]/.test(src[i] ?? '')) adv();
      continue;
    }
    const sl = line, sc = col, start = i;
    const push = (t: TokType, v: string, extra?: Partial<Token>) => {
      tokens.push({ t, v, line: sl, col: sc, endLine: line, endCol: col, start, end: i, ...extra });
    };

    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      let s = '';
      let isFloat = false;
      if (ch === '0' && (src[i + 1] === 'x' || src[i + 1] === 'X')) {
        s = '0x';
        adv(2);
        while (/[0-9a-fA-F]/.test(src[i] ?? '')) {
          s += src[i];
          adv();
        }
      } else {
        while (/[0-9.]/.test(src[i] ?? '') || ((src[i] === 'e' || src[i] === 'E') && /[0-9+-]/.test(src[i + 1] ?? ''))) {
          if (src[i] === '.' || src[i] === 'e' || src[i] === 'E') isFloat = true;
          if ((src[i] === 'e' || src[i] === 'E') && (src[i + 1] === '+' || src[i + 1] === '-')) {
            s += src[i];
            adv();
          }
          s += src[i];
          adv();
        }
      }
      // suffixes
      while (/[uUlLfF]/.test(src[i] ?? '')) {
        if (src[i] === 'f' || src[i] === 'F') isFloat = true;
        adv();
      }
      push('num', s, { isFloat });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let s = '';
      while (/[A-Za-z0-9_]/.test(src[i] ?? '')) {
        s += src[i];
        adv();
      }
      const def = defines.get(s);
      if (def) {
        for (const d of def) tokens.push({ ...d, line: sl, col: sc, endLine: line, endCol: col, start, end: i });
        continue;
      }
      push('id', s);
      continue;
    }
    if (ch === '"') {
      adv();
      let s = '';
      while (i < src.length && src[i] !== '"') {
        if (src[i] === '\n') err('String literal is missing its closing quote "', sl, sc, 'Add a " at the end of the text on this line.');
        if (src[i] === '\\') s += readEscape();
        else {
          s += src[i];
          adv();
        }
      }
      if (i >= src.length) err('String literal is missing its closing quote "', sl, sc);
      adv();
      push('str', s);
      continue;
    }
    if (ch === "'") {
      adv();
      let s = '';
      if (src[i] === '\\') s = readEscape();
      else {
        s = src[i] ?? '';
        adv();
      }
      if (src[i] !== "'") {
        err(
          'Character literal is not closed or holds more than one character',
          sl,
          sc,
          "Single quotes hold exactly one character, like 'a'. For text use double quotes: \"hello\".",
        );
      }
      adv();
      push('char', s);
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (op) {
      adv(op.length);
      push('op', op);
      continue;
    }
    err(`Unexpected character '${ch}'`, sl, sc, 'This character is not valid C++ here. Remove it or check for a typo.');
  }
  tokens.push({ t: 'eof', v: '<end of file>', line, col, endLine: line, endCol: col, start: i, end: i });
  return { tokens, includes };
}
