// Runs user code inside a dedicated Web Worker: no DOM, no access to the page, no network
// use by the interpreter (it never calls eval/Function), and the main thread kills it on timeout.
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
