/*
 * WHAT THIS FILE DOES
 *   Defines the "trace" format: the data that describes one complete run of a
 *   program. It is the contract between the execution engine and the screen.
 *
 * HOW IT WORKS
 *   - A RunResult holds the output, the diagnostics (errors/warnings with
 *     explanations) and a list of Steps.
 *   - Each Step records the line, a description, the events (compare, swap, write,
 *     call, output, input...) and a full snapshot of the call stack and objects.
 *   - The UI only ever reads this format. Every language (C++, C, Java, Python)
 *     produces the same structure, so the visualizer works for all of them.
 */

export interface SrcLoc {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

/** A serialized runtime value, safe to send across the worker boundary. */
export type SValue =
  | { k: 'prim'; type: string; text: string; num?: number }
  | { k: 'ref'; id: number }
  | { k: 'uninit'; type: string };

export type ObjKind = 'array' | 'vector' | 'string' | 'stack' | 'queue';

export interface SObject {
  id: number;
  kind: ObjKind;
  elemType: string;
  items: SValue[];
  /** language-specific type label, e.g. "list", "int[]", "ArrayList<Integer>" */
  typeLabel?: string;
}

export interface SVar {
  name: string;
  type: string;
  value: SValue;
  isRef?: boolean;
}

export interface SFrame {
  callId: number;
  func: string;
  line: number;
  vars: SVar[];
}

export interface CellRef {
  obj: number;
  idx: number;
}

export type TraceEvent =
  | { type: 'compare'; text: string; left: string; op: string; right: string; result: boolean; cells: CellRef[] }
  | { type: 'read'; obj: number; idx: number }
  | { type: 'write'; obj: number; idx: number; old: string; val: string }
  | { type: 'swap'; obj: number; i: number; j: number; auto?: boolean }
  | { type: 'call'; callId: number; func: string; args: string }
  | { type: 'return'; callId: number; func: string; value: string }
  | { type: 'output'; text: string }
  | { type: 'input'; text: string; target: string }
  | { type: 'container'; obj: number; op: string; value?: string };

export interface LoopInfo {
  line: number;
  kind: 'for' | 'while' | 'do-while' | 'range-for';
  iter: number;
  header: string;
}

export interface Counters {
  comparisons: number;
  swaps: number;
  writes: number;
  calls: number;
}

export type StepKind =
  | 'start'
  | 'decl'
  | 'assign'
  | 'expr'
  | 'cond'
  | 'loop'
  | 'call'
  | 'return'
  | 'output'
  | 'input'
  | 'jump'
  | 'end'
  | 'error';

export interface Step {
  index: number;
  line: number;
  loc?: SrcLoc;
  kind: StepKind;
  desc: string;
  events: TraceEvent[];
  frames: SFrame[];
  globals: SVar[];
  objects: Record<number, SObject>;
  /** pointer-like integer variables per displayed object, e.g. i, j, low, mid */
  pointers: Record<number, { name: string; idx: number }[]>;
  outputLen: number;
  loops: LoopInfo[];
  callId: number;
  counters: Counters;
}

export interface CallNode {
  id: number;
  parent: number | null;
  func: string;
  args: string;
  ret?: string;
  startStep: number;
  endStep?: number;
  depth: number;
}

export type DiagCategory =
  | 'syntax'
  | 'compile'
  | 'unsupported'
  | 'runtime'
  | 'out-of-bounds'
  | 'infinite-loop'
  | 'recursion'
  | 'uninitialized'
  | 'logic'
  | 'style';

export interface Diagnostic {
  severity: 'error' | 'warning' | 'info' | 'success';
  category: DiagCategory;
  title: string;
  line?: number;
  col?: number;
  endCol?: number;
  /** what the code is currently doing */
  doing?: string;
  /** what it should be doing */
  should?: string;
  /** the expected variable / array state */
  expected?: string;
  /** a nudge toward the fix (never a full rewrite) */
  hint?: string;
  stepIndex?: number;
}

export interface RunResult {
  ok: boolean;
  steps: Step[];
  output: string;
  input: string;
  diagnostics: Diagnostic[];
  calls: CallNode[];
  truncated: boolean;
  /** objId -> idx -> last step index where that cell was written (for "settled" highlighting) */
  lastWrite: Record<number, Record<number, number>>;
  stats: { ops: number; ms: number };
  /** set when the program is waiting for console input (interactive mode) */
  needsInput?: { target: string };
}

export interface LanguageBackend {
  id: string;
  name: string;
  monacoLanguage: string;
  run(code: string, input: string): RunResult;
}
