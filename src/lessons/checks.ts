/*
 * WHAT THIS FILE DOES
 *   Lesson checks: after a run finishes, they decide whether the program actually
 *   solved the lesson, and explain logic mistakes that are not crashes.
 *
 * HOW IT WORKS
 *   They inspect the recorded trace (not just the output):
 *   - "sorted": is the array sorted at the end? If not, it explains why: sorted in
 *     the wrong direction (flipped comparison), values lost or duplicated (missing
 *     temp variable in a swap), loops that stop too early, or nothing changed.
 *   - "search": is the returned index right for the target? For binary search it
 *     also checks the array is sorted and the low/high update rules.
 *   - "output": does the printed output match the expected text?
 */
import type { Diagnostic, RunResult, SValue, Step } from '../engine/types';

export type LessonCheck =
  | { type: 'sorted'; array: string }
  | { type: 'search'; array: string; target: string; algo: 'linear' | 'binary' }
  | { type: 'output'; expected: string };

const fmtArr = (a: number[]) => `[${a.join(', ')}]`;

function mainVar(step: Step, name: string): SValue | undefined {
  const main = step.frames.find((f) => f.func === 'main' || f.func === '<module>');
  return main?.vars.find((v) => v.name === name)?.value ?? step.globals.find((v) => v.name === name)?.value;
}

function arrayAt(step: Step, name: string): { id: number; vals: (number | null)[] } | undefined {
  const v = mainVar(step, name);
  if (!v || v.k !== 'ref') return;
  const o = step.objects[v.id];
  if (!o) return;
  return { id: o.id, vals: o.items.map((x) => (x.k === 'prim' && x.num !== undefined ? x.num : null)) };
}

/** state of `name` right before the algorithm first modifies it (input reading excluded) */
function initialArray(r: RunResult, name: string): { id: number; vals: number[] } | undefined {
  let lastGood: { id: number; vals: number[] } | undefined;
  for (const s of r.steps) {
    const a = arrayAt(s, name);
    if (!a) continue;
    const modifies = s.kind !== 'input' && s.kind !== 'decl' && s.events.some((e) => (e.type === 'write' && e.obj === a.id) || (e.type === 'swap' && e.obj === a.id));
    if (modifies) return lastGood;
    if (a.vals.every((x) => x !== null)) lastGood = { id: a.id, vals: a.vals as number[] };
  }
  return lastGood;
}

function compareLine(r: RunResult, objId?: number): number | undefined {
  const count = new Map<number, number>();
  for (const s of r.steps) {
    for (const e of s.events) {
      if (e.type === 'compare' && e.cells.length >= 1 && (objId === undefined || e.cells.some((c) => c.obj === objId) || e.cells.length === 2)) {
        count.set(s.line, (count.get(s.line) ?? 0) + 1);
      }
    }
  }
  let best: number | undefined;
  let bc = 0;
  for (const [l, c] of count) if (c > bc) [best, bc] = [l, c];
  return best;
}

function lastNumberPrinted(out: string): number | undefined {
  const m = out.match(/-?\d+/g);
  return m ? Number(m[m.length - 1]) : undefined;
}

export function runCheck(check: LessonCheck, r: RunResult): Diagnostic | null {
  if (!r.ok || r.steps.length === 0) return null;
  const last = r.steps[r.steps.length - 1];
  const counters = last.counters;

  if (check.type === 'output') {
    const norm = (s: string) => s.split('\n').map((l) => l.trim()).join('\n').trim();
    const got = norm(r.output);
    const exp = norm(check.expected);
    if (got === exp) {
      return { severity: 'success', category: 'logic', title: 'Correct output!', doing: `Your program printed exactly the expected result.`, expected: check.expected };
    }
    return {
      severity: 'error',
      category: 'logic',
      title: 'The output is not what this exercise expects',
      doing: `Your program printed:\n${r.output.trim() || '(nothing)'}`,
      should: 'Compare it line by line with the expected output.',
      expected: check.expected,
      hint: 'Use Step Forward / History to find the first step where a variable takes a value you did not expect.',
    };
  }

  if (check.type === 'sorted') {
    const init = initialArray(r, check.array);
    const fin = arrayAt(last, check.array);
    if (!init || !fin) {
      return { severity: 'info', category: 'logic', title: `Could not check the result automatically`, doing: `This exercise checks an array named "${check.array}" in main(). Keep that name to get automatic feedback.` };
    }
    const finVals = fin.vals as number[];
    const expected = [...init.vals].sort((a, b) => a - b);
    const ok = finVals.length === expected.length && finVals.every((x, i) => x === expected[i]);
    if (ok) {
      return {
        severity: 'success',
        category: 'logic',
        title: `Correct! ${check.array} is sorted`,
        doing: `${fmtArr(init.vals)} → ${fmtArr(finVals)} using ${counters.comparisons} element comparisons and ${counters.swaps} swaps (${counters.writes} element writes).`,
      };
    }
    const cl = compareLine(r, fin.id);
    const sameMultiset = [...finVals].sort((a, b) => a - b).every((x, i) => x === expected[i]);
    const isDesc = finVals.every((x, i) => i === 0 || finVals[i - 1] >= x);
    const unchanged = finVals.every((x, i) => x === init.vals[i]);
    let hint: string;
    let doing = `${check.array} started as ${fmtArr(init.vals)} and ended as ${fmtArr(finVals)}, which is not in ascending order.`;
    let line = cl;
    if (!sameMultiset) {
      const cnt = (a: number[]) => a.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<number, number>());
      const ci = cnt(init.vals), cf = cnt(finVals);
      const lost = [...ci.keys()].filter((k) => (cf.get(k) ?? 0) < ci.get(k)!);
      const dup = [...cf.keys()].filter((k) => cf.get(k)! > (ci.get(k) ?? 0));
      doing += ` Values were changed, not just rearranged: ${lost.length ? `lost ${lost.join(', ')}` : ''}${lost.length && dup.length ? '; ' : ''}${dup.length ? `duplicated ${dup.join(', ')}` : ''}.`;
      hint = 'A sort must only rearrange values. When exchanging two elements, the first assignment overwrites a value you still need. Save it in a temporary variable first, or use swap(a, b).';
      const w = r.steps.find((s) => s.events.some((e) => e.type === 'write' && e.obj === fin.id) && s.kind !== 'input');
      line = w?.line ?? cl;
    } else if (unchanged) {
      hint = 'Nothing was ever rearranged. Either your swap condition is never true, or the swap changes copies instead of the array (e.g. a swap function without & parameters).';
    } else if (isDesc) {
      hint = `The array is sorted in DESCENDING order, so the comparison that decides when to swap is reversed${cl ? ` (line ${cl})` : ''}. For ascending order, swap when the left element is GREATER than the right one.`;
    } else {
      const firstBad = finVals.findIndex((x, i) => x !== expected[i]);
      hint = `Positions 0..${firstBad - 1} are right, but position ${firstBad} holds ${finVals[firstBad]} instead of ${expected[firstBad]}. This usually means a loop stops too early (too few passes, or an inner bound that is too small). Step through the last pass and check which comparisons never happen.`;
    }
    return {
      severity: 'error',
      category: 'logic',
      title: 'Logic error: the array is not sorted correctly',
      line,
      doing,
      should: 'After sorting, every element must be ≤ the one after it, and the same values must still be present.',
      expected: `${check.array} = ${fmtArr(expected)}`,
      hint,
    };
  }

  if (check.type === 'search') {
    const init = initialArray(r, check.array);
    const tv = mainVar(last, check.target);
    if (!init || !tv || tv.k !== 'prim' || tv.num === undefined) {
      return { severity: 'info', category: 'logic', title: 'Could not check the result automatically', doing: `This exercise looks for an array "${check.array}" and a variable "${check.target}" in main().` };
    }
    const target = tv.num;
    const arr = init.vals;
    const printed = lastNumberPrinted(r.output);
    const isSorted = arr.every((x, i) => i === 0 || arr[i - 1] <= x);
    if (check.algo === 'binary' && !isSorted) {
      return {
        severity: 'warning',
        category: 'logic',
        title: 'Binary search needs a sorted array',
        doing: `${check.array} = ${fmtArr(arr)} is not sorted, so discarding half of it can throw away the target.`,
        should: 'Sort the array first, or use linear search.',
      };
    }
    const valid = check.algo === 'linear' ? [arr.indexOf(target)] : arr.map((x, i) => (x === target ? i : -2)).filter((i) => i >= 0);
    if (valid.length === 0) valid.push(-1);
    const expectedText = valid[0] === -1 ? `-1 (${target} is not in the array)` : `${valid[0]} (${check.array}[${valid[0]}] = ${target})`;
    if (printed !== undefined && valid.includes(printed)) {
      const compares = counters.comparisons;
      return {
        severity: 'success',
        category: 'logic',
        title: 'Correct result!',
        doing: `Found ${target} → ${printed} with ${compares} element comparison${compares === 1 ? '' : 's'} (array size ${arr.length}${check.algo === 'binary' ? `, at most ⌈log₂ ${arr.length + 1}⌉ = ${Math.ceil(Math.log2(arr.length + 1))} needed` : ''}).`,
      };
    }
    let hint = 'Step through and watch which part of the array is discarded at each step.';
    if (check.algo === 'binary') {
      const pos = valid[0];
      hint = `The target ${target} is at index ${pos}. Step through and, at each comparison, ask: is the target to the LEFT or RIGHT of mid? If arr[mid] < target, the target is on the right, so the left half (including mid) should be discarded: low = mid + 1. If arr[mid] > target, discard the right half: high = mid - 1.`;
    }
    return {
      severity: 'error',
      category: 'logic',
      title: 'Logic error: wrong search result',
      line: compareLine(r, init.id),
      doing: `Your program printed ${printed ?? 'nothing'} when searching for ${target} in ${fmtArr(arr)}.`,
      should: 'Print the index of the target, or -1 if it is not present.',
      expected: expectedText,
      hint,
    };
  }
  return null;
}
