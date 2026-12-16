/*
 * WHAT THIS FILE DOES
 *   The entry point of the execution engine for every language: runCode(lang, code,
 *   input) turns source code into a RunResult.
 *
 * HOW IT WORKS
 *   1. Parse: Python goes to python/parser.ts, C/C++/Java go to cpp/parser.ts.
 *      Both produce the same tree of the program (an AST, see ast.ts).
 *      Syntax errors stop here and are returned as explained diagnostics.
 *   2. Check: analyzer.ts looks for mistakes before running (undeclared names,
 *      wrong method names, missing main...). Errors stop the run.
 *   3. Run: interpreter.ts executes the tree step by step and records the trace.
 *      Runtime errors (out-of-bounds, divide by zero, endless recursion...) are
 *      recorded as a final error step with an explanation.
 *   4. In interactive mode, running out of input is not an error: the result says
 *      needsInput so the console can ask the user.
 */
import type { Diagnostic, LanguageBackend, RunResult } from '../../engine/types';
import { parse } from './parser';
import { parsePython } from '../python/parser';
import type { Lang } from './ast';
import { analyze } from './analyzer';
import { CompileError } from './lexer';
import { Interpreter, NeedInputSig, RuntimeErr } from './interpreter';

export interface RunOptions {
  /** when true, running out of input pauses the run (result.needsInput) instead of being an error */
  interactive?: boolean;
}

export function runCpp(code: string, input: string): RunResult {
  return runCode('cpp', code, input);
}

export function runCode(lang: Lang, code: string, input: string, opts: RunOptions = {}): RunResult {
  const t0 = performance.now();
  const base: RunResult = { ok: false, steps: [], output: '', input, diagnostics: [], calls: [], truncated: false, lastWrite: {}, stats: { ops: 0, ms: 0 } };
  let prog;
  try {
    prog = lang === 'python' ? parsePython(code) : parse(code, lang);
  } catch (e) {
    if (e instanceof CompileError) {
      base.diagnostics.push(e.diag);
      return base;
    }
    throw e;
  }
  const staticDiags = analyze(prog);
  base.diagnostics.push(...staticDiags);
  if (staticDiags.some((d) => d.severity === 'error')) return base;

  const interp = new Interpreter(prog, input, { interactive: opts.interactive });
  let runtime: Diagnostic | undefined;
  let needsInput: { target: string } | undefined;
  try {
    interp.run();
  } catch (e) {
    if (e instanceof NeedInputSig) {
      needsInput = { target: e.target };
      interp.recordPause(e.target);
    } else if (e instanceof RuntimeErr) runtime = e.diag;
    else if (e instanceof RangeError) {
      runtime = {
        severity: 'error',
        category: 'recursion',
        title: 'Recursion is too deep (stack overflow)',
        doing: 'Function calls are nested so deeply that the call stack ran out of space.',
        should: 'Each recursive call should move toward a base case that stops the recursion.',
        hint: 'Check your base case and that each call uses a smaller argument.',
      };
    } else if (e instanceof CompileError) runtime = e.diag;
    else {
      runtime = { severity: 'error', category: 'runtime', title: `Internal interpreter error: ${(e as Error).message}`, hint: 'This construct may not be supported by the visualizer yet.' };
    }
    if (runtime) interp.recordError(runtime);
  }
  return {
    ok: !runtime && !needsInput,
    needsInput,
    steps: interp.steps,
    output: interp.output,
    input,
    diagnostics: [...base.diagnostics, ...interp.warnings, ...(runtime ? [runtime] : [])],
    calls: interp.calls,
    truncated: interp.truncated,
    lastWrite: interp.lastWrite,
    stats: { ops: interp.ops, ms: Math.round(performance.now() - t0) },
  };
}

export const cppBackend: LanguageBackend = {
  id: 'cpp',
  name: 'C++ (visualizer subset)',
  monacoLanguage: 'cpp',
  run: runCpp,
};
