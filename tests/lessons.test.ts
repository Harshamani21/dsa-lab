/*
 * WHAT THIS FILE DOES
 *   Runs every lesson in every language it is available in (C++, Python, Java, C)
 *   and makes sure it works. Run with `npm test`.
 *
 * HOW IT WORKS
 *   Normal lessons must run without errors and pass their lesson check.
 *   "Challenge" lessons contain a deliberate bug, so they must produce an error or a
 *   failed check. A failure message shows the language, output and errors.
 */
import { describe, it, expect } from 'vitest';
import { runCode } from '../src/languages/cpp';
import { TOPICS, hasVariant, lessonCode } from '../src/lessons';
import { runCheck } from '../src/lessons/checks';
import type { Lang } from '../src/languages/cpp/ast';

const LANGS: Lang[] = ['cpp', 'python', 'java', 'c'];

describe('lessons', () => {
  for (const lang of LANGS)
    for (const t of TOPICS)
      for (const l of t.lessons) {
        if (!hasVariant(l, lang)) continue;
        it(`${lang}: ${t.id}/${l.id}`, () => {
          const { code, input } = lessonCode(l, lang);
          const r = runCode(lang, code, input ?? '');
          const errs = r.diagnostics.filter((d) => d.severity === 'error');
          const chk = l.check ? runCheck(l.check, r) : null;
          const info = `${lang}/${l.id}: out=${JSON.stringify(r.output.slice(0, 60))} errs=${errs.map((e) => `${e.title} (line ${e.line})`).join('|')} check=${chk?.severity}:${chk?.title}`;
          if (!l.challenge) {
            expect(errs, info).toEqual([]);
            if (chk) expect(chk.severity, info).toBe('success');
          } else expect(errs.length + (chk?.severity === 'error' ? 1 : 0), info).toBeGreaterThan(0);
        });
      }
});
