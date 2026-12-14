export interface Snippet {
  id: string;
  name: string;
  lang?: string;
  code: string;
  input: string;
  savedAt: number;
}
const KEY = 'dsa-lab:snippets';

// storage can be unavailable (private mode, sandboxed frames): never let it break the app
export function safeGet(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
export function safeSet(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* ignore */
  }
}
function safeRemove(k: string) {
  try {
    localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}

export function loadSnippets(): Snippet[] {
  try {
    return JSON.parse(safeGet(KEY) ?? '[]');
  } catch {
    return [];
  }
}
export function saveSnippets(s: Snippet[]) {
  safeSet(KEY, JSON.stringify(s));
}
export function loadDraft(lessonId: string): { code: string; input: string } | null {
  try {
    const raw = safeGet(`dsa-lab:draft:${lessonId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
export function saveDraft(lessonId: string, code: string, input: string) {
  safeSet(`dsa-lab:draft:${lessonId}`, JSON.stringify({ code, input }));
}
export function clearDraft(lessonId: string) {
  safeRemove(`dsa-lab:draft:${lessonId}`);
}
