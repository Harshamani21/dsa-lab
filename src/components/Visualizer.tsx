/*
 * WHAT THIS FILE DOES
 *   The live visualization panel. It draws the program's data at the current step:
 *   arrays and lists as cells or bars, 2-D arrays as grids, stacks and queues,
 *   simple variables, and the recursion tree.
 *
 * HOW IT WORKS
 *   Nothing here is pre-animated. It reads the snapshot recorded for the step:
 *   - collectObjects() finds every array/list reachable from the variables in scope.
 *   - The step's events say what happened: cells being compared (yellow + an arc),
 *     swapped (red, with a swap animation), written (blue) or read.
 *   - Integer variables used as indexes (i, j, low, mid, high...) are drawn as
 *     pointer arrows under the cells they point at.
 *   - Cells that will never change again (from RunResult.lastWrite) turn green.
 *   - The recursion tree is built from the list of function calls and highlights
 *     the calls that are active at this step.
 */
import { useMemo, useState } from 'react';
import type { CallNode, RunResult, SObject, Step, SValue, TraceEvent } from '../engine/types';

// ------------------------------------------------------------------ helpers
interface DisplayObj {
  obj: SObject;
  labels: string[];
  scope: 'current' | 'caller' | 'global';
  owner: string;
}

function collectObjects(step: Step): DisplayObj[] {
  const out = new Map<number, DisplayObj>();
  const add = (v: SValue, name: string, scope: DisplayObj['scope'], owner: string) => {
    if (v.k !== 'ref') return;
    const obj = step.objects[v.id];
    if (!obj) return;
    const ex = out.get(obj.id);
    if (ex) {
      const label = scope === 'current' ? name : `${owner}: ${name}`;
      if (!ex.labels.includes(label)) ex.labels.push(label);
      return;
    }
    out.set(obj.id, { obj, labels: [name], scope, owner });
  };
  const frames = step.frames;
  const cur = frames[frames.length - 1];
  if (cur) cur.vars.forEach((v) => add(v.value, v.name, 'current', cur.func));
  step.globals.forEach((v) => add(v.value, v.name, 'global', 'global'));
  for (let i = frames.length - 2; i >= 0; i--) frames[i].vars.forEach((v) => add(v.value, v.name, 'caller', frames[i].func));
  return [...out.values()].slice(0, 10);
}

interface StepMarks {
  compare: Map<string, { result: boolean; text: string }>;
  swaps: { obj: number; i: number; j: number }[];
  writes: Set<string>;
  reads: Set<string>;
  container: Extract<TraceEvent, { type: 'container' }>[];
  compares: Extract<TraceEvent, { type: 'compare' }>[];
}

function marksOf(step: Step): StepMarks {
  const m: StepMarks = { compare: new Map(), swaps: [], writes: new Set(), reads: new Set(), container: [], compares: [] };
  for (const e of step.events) {
    if (e.type === 'compare') {
      m.compares.push(e);
      e.cells.forEach((c) => m.compare.set(`${c.obj}:${c.idx}`, { result: e.result, text: `${e.left} ${e.op} ${e.right}` }));
    } else if (e.type === 'swap') m.swaps.push(e);
    else if (e.type === 'write') m.writes.add(`${e.obj}:${e.idx}`);
    else if (e.type === 'read') m.reads.add(`${e.obj}:${e.idx}`);
    else if (e.type === 'container') m.container.push(e);
  }
  return m;
}

const isMatrix = (o: SObject, step: Step) => o.items.length > 0 && o.items.every((x) => x.k === 'ref' && step.objects[x.id]);

function cellText(v: SValue): string {
  if (v.k === 'prim') return v.text;
  if (v.k === 'uninit') return '?';
  return '…';
}

// ------------------------------------------------------------------ array
function ArrayView({
  d, step, prev, marks, result, stepIdx, bars,
}: { d: DisplayObj; step: Step; prev?: Step; marks: StepMarks; result: RunResult; stepIdx: number; bars: boolean }) {
  const o = d.obj;
  const n = o.items.length;
  const W = n > 24 ? 30 : n > 14 ? 38 : 48;
  const G = n > 24 ? 3 : 6;
  const pointers = step.pointers[o.id] ?? [];
  const hasLeftGhost = pointers.some((p) => p.idx === -1);
  const hasRightGhost = pointers.some((p) => p.idx === n);
  const offset = hasLeftGhost ? W + G : 0;
  const prevObj = prev?.objects[o.id];
  const lastWrite = result.lastWrite[o.id];
  const showSettled = result.ok && !!lastWrite && Object.keys(lastWrite).length > 0 && o.kind !== 'string';
  const nums = o.items.map((x) => (x.k === 'prim' && x.num !== undefined ? x.num : 0));
  const maxAbs = Math.max(1, ...nums.map(Math.abs));
  const swapFor = new Map<number, number>();
  for (const s of marks.swaps) {
    if (s.obj !== o.id) continue;
    swapFor.set(s.i, s.j);
    swapFor.set(s.j, s.i);
  }
  const cmpCells = [...marks.compare.keys()].filter((k) => k.startsWith(`${o.id}:`)).map((k) => Number(k.split(':')[1]));
  const cmpInfo = cmpCells.length ? marks.compare.get(`${o.id}:${cmpCells[0]}`) : undefined;
  const xOf = (i: number) => offset + i * (W + G) + W / 2;
  const totalW = offset + n * (W + G) + (hasRightGhost ? W + G : 0);
  const containerOps = marks.container.filter((c) => c.obj === o.id);

  // group pointers per index
  const ptrAt = new Map<number, string[]>();
  pointers.forEach((p) => ptrAt.set(p.idx, [...(ptrAt.get(p.idx) ?? []), p.name]));

  return (
    <div className={`rounded-xl border p-3 ${d.scope === 'current' ? 'border-slate-700/70 bg-slate-900/60' : 'border-slate-800 bg-slate-900/30 opacity-80'}`}>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-mono text-sm font-semibold text-sky-300">{d.labels[0]}</span>
        {d.labels.length > 1 && (
          <span className="text-[10px] text-violet-300/80" title="The same array is visible under several names (passed by reference)">
            ⇄ same as {d.labels.slice(1).join(', ')}
          </span>
        )}
        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
          {o.typeLabel ? `${o.typeLabel} (${n})` : o.kind === 'array' ? `${o.elemType}[${n}]` : o.kind === 'string' ? `string (${n})` : `vector<${o.elemType}> (${n})`}
        </span>
        {d.scope !== 'current' && <span className="text-[10px] text-slate-500">in {d.owner}()</span>}
        {containerOps.map((c, k) => (
          <span key={k} className="anim-in rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
            {c.op}{c.value ? ` ${c.value}` : ''}
          </span>
        ))}
        {cmpInfo && (
          <span className={`anim-in ml-auto rounded px-2 py-0.5 font-mono text-[11px] ${cmpInfo.result ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>
            {cmpInfo.text} → {cmpInfo.result ? 'true' : 'false'}
          </span>
        )}
      </div>
      {n === 0 ? (
        <div className="py-3 text-center text-xs italic text-slate-500">empty</div>
      ) : (
        <div className="overflow-x-auto pb-1">
          <div className="relative" style={{ width: totalW, paddingTop: cmpCells.length === 2 ? 26 : 4 }}>
            {cmpCells.length === 2 && (
              <svg className="pointer-events-none absolute left-0 top-0" width={totalW} height={28}>
                {(() => {
                  const [a, b] = [Math.min(...cmpCells), Math.max(...cmpCells)];
                  const x1 = xOf(a), x2 = xOf(b);
                  const color = cmpInfo?.result ? '#34d399' : '#fbbf24';
                  return (
                    <g>
                      <path d={`M ${x1} 26 C ${x1} 4, ${x2} 4, ${x2} 26`} stroke={color} strokeWidth={2} fill="none" strokeDasharray="4 3" />
                      <polygon points={`${x2 - 4},20 ${x2 + 4},20 ${x2},27`} fill={color} />
                    </g>
                  );
                })()}
              </svg>
            )}
            <div className="flex items-end" style={{ gap: G, paddingLeft: offset, minHeight: bars ? 110 : undefined }}>
              {o.items.map((v, i) => {
                const key = `${o.id}:${i}`;
                const cmp = marks.compare.get(key);
                const swapWith = swapFor.get(i);
                const written = marks.writes.has(key);
                const read = marks.reads.has(key);
                const settled = showSettled && stepIdx >= (lastWrite?.[i] ?? -1) && !cmp && swapWith === undefined && !written;
                const changed = prevObj && prevObj.items[i] && cellText(prevObj.items[i]) !== cellText(v);
                let cls = 'border-slate-600 bg-slate-800 text-slate-100';
                if (v.k === 'uninit') cls = 'border-dashed border-slate-700 bg-slate-900 text-slate-600';
                if (settled) cls = 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200';
                if (read) cls = 'border-sky-400 bg-sky-500/10 text-sky-100';
                if (written) cls = 'border-blue-400 bg-blue-500/25 text-white';
                if (cmp) cls = 'border-amber-400 bg-amber-500/20 text-amber-100';
                if (swapWith !== undefined) cls = 'border-rose-400 bg-rose-500/25 text-white';
                const style: React.CSSProperties = { width: W };
                let anim = '';
                if (swapWith !== undefined) {
                  anim = 'anim-swap';
                  (style as Record<string, string | number>)['--dx'] = `${(swapWith - i) * (W + G)}px`;
                  (style as Record<string, string | number>)['--dy'] = `${swapWith > i ? -22 : 22}px`;
                } else if (changed || written) anim = 'anim-pop';
                else if (cmp) anim = 'anim-ring';
                const h = bars ? Math.max(6, Math.round((Math.abs(nums[i]) / maxAbs) * 90)) : undefined;
                return (
                  <div key={anim ? `${key}:${step.index}` : key} className={`flex flex-col items-center ${anim}`} style={style}>
                    {bars && v.k === 'prim' && (
                      <div className={`mb-1 w-full rounded-t border ${cls}`} style={{ height: h }} />
                    )}
                    <div
                      className={`flex items-center justify-center rounded-md border-2 font-mono font-semibold transition-colors duration-200 ${cls}`}
                      style={{ width: W, height: bars ? 26 : W, fontSize: W < 40 ? 11 : 14 }}
                      title={`${d.labels[0]}[${i}] = ${cellText(v)}`}
                    >
                      {cellText(v).length > 6 ? cellText(v).slice(0, 5) + '…' : cellText(v)}
                    </div>
                  </div>
                );
              })}
            </div>
            {/* indices */}
            <div className="mt-1 flex" style={{ gap: G, paddingLeft: offset }}>
              {o.items.map((_, i) => (
                <div key={i} className="text-center font-mono text-[10px] text-slate-500" style={{ width: W }}>{i}</div>
              ))}
            </div>
            {/* pointers */}
            {pointers.length > 0 && (
              <div className="relative mt-0.5" style={{ height: 14 + 14 * Math.max(...[...ptrAt.values()].map((v) => v.length)) }}>
                {[...ptrAt.entries()].map(([idx, names]) => (
                  <div key={idx} className="absolute flex flex-col items-center transition-all duration-300" style={{ left: xOf(idx) - 30, width: 60 }}>
                    <span className={`text-xs leading-none ${idx < 0 || idx >= n ? 'text-rose-400' : 'text-fuchsia-400'}`}>▲</span>
                    {names.map((nm) => (
                      <span key={nm} className={`font-mono text-[11px] font-semibold leading-tight ${idx < 0 || idx >= n ? 'text-rose-300' : 'text-fuchsia-300'}`}>{nm}</span>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ matrix (2D)
function MatrixView({ d, step, marks }: { d: DisplayObj; step: Step; marks: StepMarks }) {
  const rows = d.obj.items.map((r) => (r.k === 'ref' ? step.objects[r.id] : undefined)).filter(Boolean) as SObject[];
  const cols = Math.max(0, ...rows.map((r) => r.items.length));
  const ptrs = step.pointers[d.obj.id] ?? [];
  return (
    <div className={`rounded-xl border p-3 ${d.scope === 'current' ? 'border-slate-700/70 bg-slate-900/60' : 'border-slate-800 bg-slate-900/30 opacity-80'}`}>
      <div className="mb-2 flex items-center gap-2 text-xs">
        <span className="font-mono text-sm font-semibold text-sky-300">{d.labels.join(' = ')}</span>
        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">{rows.length} × {cols}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="border-separate font-mono text-xs" style={{ borderSpacing: 3 }}>
          <thead>
            <tr>
              <th />
              {Array.from({ length: cols }, (_, j) => (
                <th key={j} className="px-1 text-[10px] font-normal text-slate-500">{j}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const rowPtr = ptrs.filter((p) => p.idx === i).map((p) => p.name);
              const colPtr = new Map<number, string[]>();
              (step.pointers[r.id] ?? []).forEach((p) => colPtr.set(p.idx, [...(colPtr.get(p.idx) ?? []), p.name]));
              return (
                <tr key={r.id}>
                  <td className="pr-1 text-right text-[10px] text-slate-500">
                    {rowPtr.length > 0 && <span className="mr-1 text-fuchsia-300">{rowPtr.join(',')}▶</span>}
                    {i}
                  </td>
                  {r.items.map((v, j) => {
                    const key = `${r.id}:${j}`;
                    let cls = 'bg-slate-800 text-slate-200 border-slate-700';
                    if (v.k === 'uninit') cls = 'bg-slate-900 text-slate-600 border-dashed border-slate-700';
                    if (marks.reads.has(key)) cls = 'bg-sky-500/15 text-sky-100 border-sky-500';
                    if (marks.writes.has(key)) cls = 'bg-blue-500/30 text-white border-blue-400 anim-pop';
                    if (marks.compare.has(key)) cls = 'bg-amber-500/20 text-amber-100 border-amber-400';
                    return (
                      <td key={j} className={`h-8 min-w-9 rounded border px-1.5 text-center ${cls}`} title={`[${i}][${j}]`}>
                        {cellText(v)}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ stack / queue
function StackQueueView({ d, marks }: { d: DisplayObj; marks: StepMarks }) {
  const o = d.obj;
  const ops = marks.container.filter((c) => c.obj === o.id);
  const isStack = o.kind === 'stack';
  const last = ops[ops.length - 1];
  const items = o.items;
  return (
    <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs">
        <span className="font-mono text-sm font-semibold text-sky-300">{d.labels.join(' = ')}</span>
        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">{o.typeLabel ?? `${o.kind}<${o.elemType}>`} ({items.length})</span>
        {last && (
          <span className={`anim-in rounded px-1.5 py-0.5 font-mono text-[10px] ${last.op === 'push' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
            {isStack ? last.op : last.op === 'push' ? 'enqueue' : last.op === 'pop' ? 'dequeue' : last.op} {last.value ?? ''}
          </span>
        )}
      </div>
      {isStack ? (
        <div className="flex flex-col items-center">
          <div className="flex w-28 flex-col-reverse rounded-b-lg border-x-2 border-b-2 border-slate-500 p-1.5" style={{ minHeight: 40 }}>
            {items.map((v, i) => (
              <div
                key={i}
                className={`my-0.5 flex h-8 items-center justify-center rounded border font-mono text-sm ${i === items.length - 1 ? 'border-sky-400 bg-sky-500/20' : 'border-slate-600 bg-slate-800'} ${i === items.length - 1 && last?.op === 'push' ? 'anim-in' : ''}`}
              >
                {cellText(v)}
              </div>
            ))}
            {items.length === 0 && <div className="py-1 text-center text-[11px] italic text-slate-500">empty</div>}
          </div>
          {items.length > 0 && <div className="order-first mb-1 text-[10px] text-sky-400">top ▼</div>}
        </div>
      ) : (
        <div className="flex items-center gap-2 overflow-x-auto">
          <span className="text-[10px] text-slate-500">front ◀</span>
          <div className="flex gap-1.5 rounded-lg border-y-2 border-slate-500 px-1.5 py-1.5" style={{ minWidth: 60 }}>
            {items.map((v, i) => (
              <div
                key={i}
                className={`flex h-9 w-11 items-center justify-center rounded border font-mono text-sm ${i === 0 ? 'border-sky-400 bg-sky-500/20' : 'border-slate-600 bg-slate-800'} ${i === items.length - 1 && last?.op === 'push' ? 'anim-in' : ''}`}
              >
                {cellText(v)}
              </div>
            ))}
            {items.length === 0 && <span className="px-2 text-[11px] italic text-slate-500">empty</span>}
          </div>
          <span className="text-[10px] text-slate-500">◀ rear</span>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ recursion tree
export function RecursionTree({ calls, step, stepIdx }: { calls: CallNode[]; step: Step; stepIdx: number }) {
  const { nodes, edges, width, height } = useMemo(() => {
    const visible = calls.filter((c) => c.func !== 'main' && c.startStep <= stepIdx).slice(0, 150);
    const ids = new Set(visible.map((c) => c.id));
    const kids = new Map<number | null, CallNode[]>();
    for (const c of visible) {
      const p = c.parent !== null && ids.has(c.parent) ? c.parent : null;
      kids.set(p, [...(kids.get(p) ?? []), c]);
    }
    const NW = 104, NH = 34, HG = 10, VG = 26;
    const pos = new Map<number, { x: number; y: number; c: CallNode }>();
    let cursor = 0;
    let maxDepth = 0;
    const place = (c: CallNode, depth: number): number => {
      maxDepth = Math.max(maxDepth, depth);
      const ch = kids.get(c.id) ?? [];
      let x: number;
      if (!ch.length) {
        x = cursor;
        cursor += NW + HG;
      } else {
        const xs = ch.map((k) => place(k, depth + 1));
        x = (xs[0] + xs[xs.length - 1]) / 2;
      }
      pos.set(c.id, { x, y: depth * (NH + VG), c });
      return x;
    };
    (kids.get(null) ?? []).forEach((r) => place(r, 0));
    const edges: [number, number, number, number][] = [];
    for (const { c, x, y } of pos.values()) {
      if (c.parent !== null && pos.has(c.parent)) {
        const p = pos.get(c.parent)!;
        edges.push([p.x + NW / 2, p.y + NH, x + NW / 2, y]);
      }
    }
    return { nodes: [...pos.values()], edges, width: Math.max(cursor, NW), height: (maxDepth + 1) * (NH + VG) };
  }, [calls, stepIdx]);
  const active = new Set(step.frames.map((f) => f.callId));
  const current = step.callId;
  if (nodes.length < 2) return null;
  return (
    <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-3">
      <div className="mb-2 flex items-center gap-3 text-xs">
        <span className="text-sm font-semibold text-violet-300">Recursion tree</span>
        <span className="text-slate-500">{nodes.length} calls so far</span>
        <span className="ml-auto flex items-center gap-2 text-[10px] text-slate-500">
          <span className="inline-block h-2 w-2 rounded-full bg-sky-400" /> running
          <span className="inline-block h-2 w-2 rounded-full bg-violet-400" /> waiting
          <span className="inline-block h-2 w-2 rounded-full bg-slate-500" /> returned
        </span>
      </div>
      <div className="overflow-auto" style={{ maxHeight: 320 }}>
        <svg width={width + 4} height={height + 4}>
          {edges.map(([x1, y1, x2, y2], i) => (
            <path key={i} d={`M ${x1} ${y1} C ${x1} ${y1 + 14}, ${x2} ${y2 - 14}, ${x2} ${y2}`} stroke="#334155" strokeWidth={1.5} fill="none" />
          ))}
          {nodes.map(({ x, y, c }) => {
            const done = c.endStep !== undefined && c.endStep < stepIdx && !active.has(c.id);
            const isCur = c.id === current;
            const waiting = active.has(c.id) && !isCur;
            const fill = isCur ? '#0c4a6e' : waiting ? '#2e1065' : '#1e293b';
            const stroke = isCur ? '#38bdf8' : waiting ? '#a78bfa' : '#475569';
            // keep value arguments, drop arrays passed by name (e.g. "arr = arr")
            const args = c.args
              .split(', ')
              .filter((a) => !/^\w+ = [A-Za-z_]\w*$/.test(a))
              .map((a) => a.replace(/^\w+ = /, ''))
              .join(', ');
            const label = `${c.func}(${args})`;
            return (
              <g key={c.id} transform={`translate(${x},${y})`}>
                <rect width={104} height={34} rx={7} fill={fill} stroke={stroke} strokeWidth={isCur ? 2 : 1} />
                <text x={52} y={done && c.ret !== undefined ? 14 : 21} textAnchor="middle" fill="#e2e8f0" fontSize={label.length > 14 ? 9 : 11} fontFamily="monospace">
                  {label.length > 18 ? label.slice(0, 17) + '…' : label}
                </text>
                {done && c.ret !== undefined && (
                  <text x={52} y={27} textAnchor="middle" fill="#34d399" fontSize={10} fontFamily="monospace">= {c.ret}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ scalars
function Scalars({ step, prev }: { step: Step; prev?: Step }) {
  const cur = step.frames[step.frames.length - 1];
  if (!cur) return null;
  const prevFrame = prev?.frames.find((f) => f.callId === cur.callId);
  const prevMap = new Map(prevFrame?.vars.map((v) => [v.name, v.value]) ?? []);
  const scalars = cur.vars.filter((v) => v.value.k !== 'ref');
  if (!scalars.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {scalars.map((v) => {
        const pv = prevMap.get(v.name);
        const changed = !pv || cellText(pv) !== cellText(v.value);
        return (
          <div
            key={`${v.name}${changed ? step.index : ''}`}
            className={`rounded-lg border px-2.5 py-1 font-mono text-xs ${changed ? 'anim-pop border-sky-400/70 bg-sky-500/10' : 'border-slate-700 bg-slate-800/60'}`}
            title={v.type}
          >
            <span className="text-slate-400">{v.name}</span>
            <span className="mx-1 text-slate-600">=</span>
            <span className={v.value.k === 'uninit' ? 'text-slate-600' : 'font-semibold text-slate-100'}>{cellText(v.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ main
const KIND_STYLE: Record<string, string> = {
  cond: 'text-amber-300',
  loop: 'text-cyan-300',
  call: 'text-violet-300',
  return: 'text-violet-300',
  error: 'text-rose-300',
  end: 'text-emerald-300',
  output: 'text-lime-300',
  input: 'text-lime-300',
};
const KIND_LABEL: Record<string, string> = {
  decl: 'DECLARE', assign: 'UPDATE', expr: 'EXEC', cond: 'CONDITION', loop: 'LOOP', call: 'CALL', return: 'RETURN',
  output: 'OUTPUT', input: 'INPUT', jump: 'JUMP', end: 'DONE', error: 'ERROR', start: 'START',
};

export default function Visualizer({ result, stepIdx, stale }: { result: RunResult | null; stepIdx: number; stale: boolean }) {
  const [bars, setBars] = useState(false);
  if (!result || result.steps.length === 0) {
    const hasErr = result?.diagnostics.some((d) => d.severity === 'error');
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
        <div className="text-5xl opacity-30">{hasErr ? '⚠' : '▦'}</div>
        <div className="max-w-sm text-sm text-slate-400">
          {hasErr ? (
            <>The program could not start because of an error. Open the <b className="text-rose-300">Issues</b> tab for an explanation, fix the highlighted line and run again.</>
          ) : (
            <>Press <b className="text-sky-300">Run</b> to execute your code and watch it animate, or <b className="text-sky-300">Debug</b> to go step by step. Arrays, pointers, comparisons and swaps appear here — generated from your actual program.</>
          )}
        </div>
      </div>
    );
  }
  const step = result.steps[Math.min(stepIdx, result.steps.length - 1)];
  const prev = stepIdx > 0 ? result.steps[stepIdx - 1] : undefined;
  const marks = marksOf(step);
  const objs = collectObjects(step);
  const hasNumericArray = objs.some((d) => (d.obj.kind === 'array' || d.obj.kind === 'vector') && d.obj.items.some((x) => x.k === 'prim'));
  const showTree = result.calls.filter((c) => c.func !== 'main').length > 1 && result.calls.some((c) => c.depth >= 2);

  return (
    <div className="flex h-full flex-col">
      {/* action banner */}
      <div className={`border-b border-slate-800 px-4 py-2.5 ${step.kind === 'error' ? 'bg-rose-950/40' : 'bg-slate-900/40'}`}>
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${KIND_STYLE[step.kind] ?? 'text-sky-300'} bg-slate-800`}>
            {KIND_LABEL[step.kind] ?? step.kind}
          </span>
          <div key={step.index} className="anim-in min-w-0 flex-1 text-sm leading-snug text-slate-200">
            <span className="mr-2 font-mono text-xs text-slate-500">line {step.line}</span>
            {step.desc}
          </div>
        </div>
        {stale && <div className="mt-1.5 text-[11px] text-amber-400">⚠ Code changed since this run — press Run/Debug to visualize the new version.</div>}
      </div>
      <div className="flex-1 space-y-3 overflow-auto p-4">
        <div className="flex items-center gap-3">
          <Scalars step={step} prev={prev} />
          {hasNumericArray && (
            <button onClick={() => setBars((b) => !b)} className="ml-auto shrink-0 rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-400 hover:text-slate-200">
              {bars ? '▦ Cells' : '▮ Bars'}
            </button>
          )}
        </div>
        {objs.map((d) =>
          d.obj.kind === 'stack' || d.obj.kind === 'queue' ? (
            <StackQueueView key={d.obj.id} d={d} marks={marks} />
          ) : isMatrix(d.obj, step) ? (
            <MatrixView key={d.obj.id} d={d} step={step} marks={marks} />
          ) : (
            <ArrayView key={d.obj.id} d={d} step={step} prev={prev} marks={marks} result={result} stepIdx={stepIdx} bars={bars} />
          ),
        )}
        {objs.length === 0 && step.frames.length > 0 && <div className="text-xs italic text-slate-500">No arrays in scope at this step.</div>}
        {showTree && <RecursionTree calls={result.calls} step={step} stepIdx={stepIdx} />}
        {/* legend */}
        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[10px] text-slate-500">
          <Legend c="border-amber-400 bg-amber-500/20" t="being compared" />
          <Legend c="border-rose-400 bg-rose-500/25" t="swapped" />
          <Legend c="border-blue-400 bg-blue-500/25" t="written" />
          <Legend c="border-sky-400 bg-sky-500/10" t="read" />
          <Legend c="border-emerald-500/70 bg-emerald-500/15" t="final value (never changes again)" />
          <span><span className="text-fuchsia-400">▲ i</span> index variables</span>
        </div>
      </div>
    </div>
  );
}

function Legend({ c, t }: { c: string; t: string }) {
  return (
    <span className="flex items-center gap-1">
      <span className={`inline-block h-2.5 w-2.5 rounded-sm border ${c}`} />
      {t}
    </span>
  );
}
