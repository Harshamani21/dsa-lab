/*
 * WHAT THIS FILE DOES
 *   Describes the shape of a parsed program: the AST (abstract syntax tree).
 *
 * HOW IT WORKS
 *   - Expr types are expressions (a number, a name, a + b, a call, arr[i] ...).
 *   - Stmt types are statements (declarations, if, for, while, return ...).
 *   - A Program is a list of functions plus global variables.
 *   - All four languages are translated into these same shapes, which is why one
 *     interpreter can run C++, C, Java and Python.
 */
export interface Loc {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  start: number;
  end: number;
}

export type Lang = 'cpp' | 'c' | 'java' | 'python';

export interface TypeSpec {
  /** int, ll, double, bool, char, string, void, auto, vector, stack, queue, array */
  name: string;
  args?: TypeSpec[];
  ref?: boolean;
  isConst?: boolean;
}

export type Expr =
  | { kind: 'Num'; value: number; isFloat: boolean; loc: Loc }
  | { kind: 'Char'; value: string; loc: Loc }
  | { kind: 'Str'; value: string; loc: Loc }
  | { kind: 'Bool'; value: boolean; loc: Loc }
  | { kind: 'Ident'; name: string; loc: Loc }
  | { kind: 'Binary'; op: string; l: Expr; r: Expr; loc: Loc }
  | { kind: 'Assign'; op: string; target: Expr; value: Expr; loc: Loc }
  | { kind: 'Unary'; op: string; arg: Expr; loc: Loc }
  | { kind: 'Update'; op: '++' | '--'; prefix: boolean; arg: Expr; loc: Loc }
  | { kind: 'Cond'; test: Expr; cons: Expr; alt: Expr; loc: Loc }
  | { kind: 'Call'; name: string; args: Expr[]; loc: Loc; nameLoc: Loc; kwargs?: Record<string, Expr>; label?: string }
  | { kind: 'Method'; obj: Expr; name: string; args: Expr[]; loc: Loc; kwargs?: Record<string, Expr>; label?: string }
  | { kind: 'TupleAssign'; targets: Expr[]; values: Expr[]; loc: Loc; label?: string }
  | { kind: 'ListComp'; elt: Expr; varName: string; iter: Expr; cond?: Expr; loc: Loc; label?: string }
  | { kind: 'Index'; obj: Expr; index: Expr; loc: Loc }
  | { kind: 'InitList'; items: Expr[]; loc: Loc }
  | { kind: 'Cast'; type: TypeSpec; arg: Expr; loc: Loc }
  | { kind: 'Construct'; type: TypeSpec; args: Expr[]; loc: Loc }
  | { kind: 'Sizeof'; arg?: Expr; type?: TypeSpec; loc: Loc }
  | { kind: 'Comparator'; name: 'greater' | 'less'; loc: Loc };

export interface Declarator {
  name: string;
  dims: (Expr | null)[];
  init?: Expr;
  ctorArgs?: Expr[];
  loc: Loc;
}

export type Stmt =
  | { kind: 'Block'; body: Stmt[]; loc: Loc }
  | { kind: 'VarDecl'; type: TypeSpec; decls: Declarator[]; loc: Loc }
  | { kind: 'ExprStmt'; expr: Expr; loc: Loc }
  | { kind: 'If'; test: Expr; cons: Stmt; alt?: Stmt; loc: Loc }
  | { kind: 'For'; init?: Stmt; test?: Expr; update?: Expr; body: Stmt; loc: Loc; headerEnd: number }
  | { kind: 'ForRange'; varType: TypeSpec; name: string; iter: Expr; body: Stmt; loc: Loc; headerEnd: number }
  | { kind: 'While'; test: Expr; body: Stmt; loc: Loc; headerEnd: number }
  | { kind: 'DoWhile'; test: Expr; body: Stmt; loc: Loc; testLoc: Loc }
  | { kind: 'Return'; value?: Expr; loc: Loc }
  | { kind: 'Break'; loc: Loc }
  | { kind: 'Continue'; loc: Loc }
  | { kind: 'Switch'; disc: Expr; cases: { test?: Expr; body: Stmt[]; loc: Loc }[]; loc: Loc }
  | { kind: 'Global'; names: string[]; loc: Loc }
  | { kind: 'Empty'; loc: Loc };

export interface Param {
  type: TypeSpec;
  name: string;
  isArray: boolean;
  loc: Loc;
}

export interface FuncDecl {
  kind: 'Func';
  ret: TypeSpec;
  name: string;
  params: Param[];
  body: Stmt & { kind: 'Block' };
  loc: Loc;
}

export interface Program {
  funcs: FuncDecl[];
  globals: (Stmt & { kind: 'VarDecl' })[];
  includes: string[];
  src: string;
  lang?: Lang;
}

export function typeToString(t: TypeSpec): string {
  let s: string;
  switch (t.name) {
    case 'll':
      s = 'long long';
      break;
    case 'dyn':
      s = 'any';
      break;
    case 'array':
      s = `${typeToString(t.args![0])}[]`;
      break;
    case 'vector':
    case 'stack':
    case 'queue':
      s = `${t.name}<${t.args ? typeToString(t.args[0]) : '?'}>`;
      break;
    default:
      s = t.name;
  }
  return (t.isConst ? 'const ' : '') + s + (t.ref ? '&' : '');
}
