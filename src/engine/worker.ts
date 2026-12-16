/*
 * WHAT THIS FILE DOES
 *   The code that runs inside the background worker (the sandbox).
 *
 * HOW IT WORKS
 *   It receives { language, code, input } from runner.ts, calls runCode() from the
 *   language engine, and posts the RunResult back. The worker has no access to the
 *   page, and the interpreter never uses eval, so user code cannot touch the site.
 */
import { runCode } from '../languages/cpp';
import type { Lang } from '../languages/cpp/ast';

self.onmessage = (e: MessageEvent<{ id: number; lang: Lang; code: string; input: string; interactive?: boolean }>) => {
  const { id, lang, code, input, interactive } = e.data;
  try {
    const result = runCode(lang ?? 'cpp', code, input, { interactive });
    (self as unknown as Worker).postMessage({ id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String((err as Error)?.stack ?? err) });
  }
};
