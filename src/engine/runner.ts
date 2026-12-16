/*
 * WHAT THIS FILE DOES
 *   Runs the user's program safely in the background and returns the result.
 *
 * HOW IT WORKS
 *   - Each run starts a fresh Web Worker (engine/worker.ts), sends it the code, the
 *     language and the input typed so far, and waits for the RunResult.
 *   - If the program takes longer than 10 seconds (for example an endless loop) the
 *     worker is terminated and a friendly "timed out" error is returned instead.
 *   - If the worker crashes, that is also turned into an error message, so the page
 *     itself never freezes or breaks.
 */
import type { RunResult } from './types';
import type { Lang } from '../languages/cpp/ast';
import RunWorker from './worker.ts?worker';

let seq = 0;

/** Execute code in a fresh, isolated worker. The worker is terminated afterwards or on timeout. */
export function runInSandbox(code: string, input: string, lang: Lang = 'cpp', interactive = false, timeoutMs = 10000): Promise<RunResult> {
  return new Promise((resolve) => {
    const worker = new RunWorker();
    const id = ++seq;
    const fail = (title: string, hint?: string): RunResult => ({
      ok: false, steps: [], output: '', input, calls: [], truncated: false, lastWrite: {}, stats: { ops: 0, ms: timeoutMs },
      diagnostics: [{ severity: 'error', category: 'runtime', title, hint }],
    });
    const timer = setTimeout(() => {
      worker.terminate();
      resolve(fail('Execution timed out', 'The sandbox stopped the program after 10 seconds. Look for a loop that never ends.'));
    }, timeoutMs);
    worker.onmessage = (e: MessageEvent<{ id: number; result?: RunResult; error?: string }>) => {
      if (e.data.id !== id) return;
      clearTimeout(timer);
      worker.terminate();
      resolve(e.data.result ?? fail('The execution engine crashed', e.data.error));
    };
    worker.onerror = (e) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(fail('The execution engine crashed', e.message));
    };
    worker.postMessage({ id, lang, code, input, interactive });
  });
}
