/*
 * WHAT THIS FILE DOES
 *   The right-hand learning panel with tabs: Lesson, Step, Variables, Call stack,
 *   I/O, History and Issues.
 *
 * HOW IT WORKS
 *   - Lesson: the topic's explanation and key ideas.
 *   - Step: a plain-English sentence for the current step ("arr[1] > arr[2] -> 5 > 3
 *     is true") plus loop and counter information.
 *   - Variables / Call stack: the values in every active function at this step.
 *   - I/O: output so far, and the input the user typed.
 *   - History: every step as a clickable list to jump around.
 *   - Issues: error and warning cards with "What your code is doing / What it should
 *     do / Expected state / Hint" and a button that jumps to the line and step.
 */
import { useEffect, useRef } from 'react';
import type { Diagnostic, RunResult, SObject, Step, SValue, SVar } from '../engine/types';
import type { Lesson } from '../lessons';

export type Tab = 'lesson' | 'step' | 'vars' | 'stack' | 'output' | 'history' | 'issues';

function valText(v: SValue, objects: Record<number, SObject>, depth = 0): string {
  if (v.k === 'prim') return v.text;
  if (v.k === 'uninit') return '? (no value)';
  const o = objects[v.id];
  if (!o) return '…';
  if (o.kind === 'string') return JSON.stringify(o.items.map((c) => (c.k === 'prim' ? c.text.replace(/^'|'$/g, '').replace('␣', ' ') : '?')).join(''));
  if (depth > 0) return `[${o.items.length} items]`;
  const items = o.items.slice(0, 16).map((x) => valText(x, objects, depth + 1));
  return `[${items.join(', ')}${o.items.length > 16 ? ', …' : ''}]`;
}

function VarTable({ vars, step, prev, prevVars }: { vars: SVar[]; step: Step; prev?: Step; prevVars?: SVar[] }) {
  const pm = new Map(prevVars?.map((v) => [v.name, v]) ?? []);
  if (!vars.length) return <div className="px-1 py-1 text-xs italic text-slate-500">(no variables yet)</div>;
  return (
    <table className="w-full text-xs">
      <tbody>
        {vars.map((v) => {
          const text = valText(v.value, step.objects);
          const pv = pm.get(v.name);
          const before = pv && prev ? valText(pv.value, prev.objects) : undefined;
          const changed = !pv || before !== text;
          return (
            <tr key={v.name} className={`border-b border-slate-800/70 ${changed ? 'bg-sky-500/10' : ''}`}>
              <td className="py-1 pr-2 align-top font-mono text-slate-300">
                {v.name}
                {v.isRef && <span className="ml-1 text-[9px] text-violet-400" title="reference / alias of the caller's variable">&amp;ref</span>}
              </td>
              <td className="py-1 pr-2 align-top font-mono text-[10px] text-slate-500">{v.type}</td>
              <td className={`break-all py-1 align-top font-mono ${v.value.k === 'uninit' ? 'text-slate-600' : 'text-slate-100'}`}>
                {text}
                {changed && before !== undefined && <span className="ml-2 text-[10px] text-slate-500">(was {before})</span>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const SEV: Record<Diagnostic['severity'], { box: string; icon: string; label: string }> = {
  error: { box: 'border-rose-500/50 bg-rose-950/30', icon: '✖', label: 'text-rose-300' },
  warning: { box: 'border-amber-500/50 bg-amber-950/20', icon: '▲', label: 'text-amber-300' },
  info: { box: 'border-sky-500/40 bg-sky-950/20', icon: 'ℹ', label: 'text-sky-300' },
  success: { box: 'border-emerald-500/50 bg-emerald-950/30', icon: '✔', label: 'text-emerald-300' },
};
const CAT_LABEL: Record<string, string> = {
  syntax: 'Syntax error',
  compile: 'Compilation error',
  unsupported: 'Not supported yet',
  runtime: 'Runtime error',
  'out-of-bounds': 'Index out of bounds',
  'infinite-loop': 'Infinite loop',
  recursion: 'Recursion error',
  uninitialized: 'Uninitialized variable',
  logic: 'Logic check',
  style: 'Style',
};

export function IssueCard({ d, onGoto }: { d: Diagnostic; onGoto: (d: Diagnostic) => void }) {
  const s = SEV[d.severity];
  return (
    <div className={`anim-in rounded-xl border p-3 text-sm ${s.box}`}>
      <div className="flex items-start gap-2">
        <span className={`mt-0.5 ${s.label}`}>{s.icon}</span>
        <div className="min-w-0 flex-1">
          <div className={`text-[10px] font-bold uppercase tracking-wider ${s.label}`}>{CAT_LABEL[d.category] ?? d.category}</div>
          <div className="font-semibold text-slate-100">{d.title}</div>
        </div>
        {(d.line || d.stepIndex !== undefined) && (
          <button onClick={() => onGoto(d)} className="shrink-0 rounded-md border border-slate-600 px-2 py-0.5 text-[11px] text-slate-300 hover:border-sky-400 hover:text-sky-300">
            {d.line ? `Line ${d.line}` : 'Show'} {d.stepIndex !== undefined ? '· step ' + (d.stepIndex + 1) : ''}
          </button>
        )}
      </div>
      <div className="mt-2 space-y-2 pl-5 text-[13px] leading-relaxed">
        {d.doing && <Part label="What your code is doing" text={d.doing} />}
        {d.should && <Part label="What it should do" text={d.should} />}
        {d.expected && <Part label="Expected state" text={d.expected} mono />}
        {d.hint && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-400">💡 Hint</div>
            <div className="whitespace-pre-wrap text-slate-200">{d.hint}</div>
          </div>
        )}
      </div>
    </div>
  );
}

function Part({ label, text, mono }: { label: string; text: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</div>
      <div className={`whitespace-pre-wrap text-slate-300 ${mono ? 'font-mono text-xs' : ''}`}>{text}</div>
    </div>
  );
}

export default function LearnPanel({
  tab, setTab, result, stepIdx, setStepIdx, diagnostics, lesson, onGoto, input,
}: {
  tab: Tab;
  setTab: (t: Tab) => void;
  result: RunResult | null;
  stepIdx: number;
  setStepIdx: (i: number) => void;
  diagnostics: Diagnostic[];
  lesson: Lesson | null;
  onGoto: (d: Diagnostic) => void;
  input: string;
}) {
  const steps = result?.steps ?? [];
  const step: Step | undefined = steps[Math.min(stepIdx, steps.length - 1)];
  const prev = stepIdx > 0 ? steps[stepIdx - 1] : undefined;
  const errCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;
  const histRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tab === 'history') histRef.current?.querySelector('[data-cur="1"]')?.scrollIntoView({ block: 'nearest' });
  }, [tab, stepIdx]);

  const tabs: [Tab, string, React.ReactNode?][] = [
    ...(lesson ? ([['lesson', 'Lesson']] as [Tab, string][]) : []),
    ['step', 'Step'],
    ['vars', 'Variables'],
    ['stack', 'Call stack'],
    ['output', 'I/O'],
    ['history', 'History'],
    [
      'issues',
      'Issues',
      errCount + warnCount > 0 ? (
        <span className={`ml-1 rounded-full px-1.5 text-[10px] font-bold ${errCount ? 'bg-rose-500 text-white' : 'bg-amber-500 text-black'}`}>{errCount + warnCount}</span>
      ) : diagnostics.some((d) => d.severity === 'success') ? (
        <span className="ml-1 text-emerald-400">✔</span>
      ) : null,
    ],
  ];

  const curFrame = step?.frames[step.frames.length - 1];
  const prevFrame = prev && curFrame ? prev.frames.find((f) => f.callId === curFrame.callId) : undefined;
  const out = result ? result.output.slice(0, step ? step.outputLen : result.output.length) : '';
  const newOut = step && prev ? result!.output.slice(prev.outputLen, step.outputLen) : '';

  // history window around current step
  const hStart = Math.max(0, stepIdx - 150);
  const hEnd = Math.min(steps.length, stepIdx + 150);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 overflow-x-auto border-b border-slate-800 bg-slate-900/50 px-1">
        {tabs.map(([id, label, badge]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex shrink-0 items-center whitespace-nowrap border-b-2 px-2.5 py-2 text-xs font-medium ${tab === id ? 'border-sky-400 text-sky-300' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
          >
            {label}
            {badge}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3 text-sm">
        {tab === 'lesson' && lesson && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-100">{lesson.title}</h2>
                {lesson.challenge && <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">DEBUG CHALLENGE</span>}
              </div>
              <p className="mt-1 text-slate-300">{lesson.summary}</p>
            </div>
            <ul className="space-y-1.5">
              {lesson.concept.map((c, i) => (
                <li key={i} className="flex gap-2 text-[13px] text-slate-300">
                  <span className="text-sky-400">•</span>
                  {c}
                </li>
              ))}
            </ul>
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-xs text-slate-400">
              {lesson.challenge ? (
                <>This program has a bug. Press <b className="text-sky-300">Run</b>, read the explanation in <b>Issues</b>, fix the code yourself and run again until the check passes. The lab never rewrites your code for you.</>
              ) : (
                <>Press <b className="text-sky-300">Debug</b> and use <b>Step ▶</b> to follow one operation at a time. Try editing the code (change the array, flip a comparison) — the visualization always comes from your current program.</>
              )}
              {lesson.check && <div className="mt-1.5 text-emerald-400/80">✔ After each run, your result is checked automatically.</div>}
            </div>
          </div>
        )}

        {tab === 'step' &&
          (step ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono">Step {stepIdx + 1} / {steps.length}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono">Line {step.line}</span>
                {curFrame && <span className="rounded bg-violet-500/15 px-2 py-0.5 font-mono text-violet-300">in {curFrame.func}()</span>}
              </div>
              <div key={step.index} className="anim-in rounded-lg border border-slate-700 bg-slate-900/70 p-3 leading-relaxed text-slate-100">{step.desc}</div>
              {step.events.filter((e) => e.type === 'compare').length > 0 && (
                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Comparisons in this step</div>
                  {step.events.map((e, i) =>
                    e.type === 'compare' ? (
                      <div key={i} className="mb-1 flex items-center gap-2 font-mono text-xs">
                        <span className="text-slate-400">{e.text}</span>
                        <span className="text-slate-600">⟶</span>
                        <span className="text-slate-200">{e.left} {e.op} {e.right}</span>
                        <span className={`rounded px-1.5 ${e.result ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>{String(e.result)}</span>
                      </div>
                    ) : null,
                  )}
                </div>
              )}
              {step.loops.length > 0 && (
                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Active loops</div>
                  {step.loops.map((l, i) => (
                    <div key={i} className="mb-1 flex items-center gap-2 text-xs" style={{ paddingLeft: i * 12 }}>
                      <span className="font-mono text-cyan-300">{l.header.length > 44 ? l.header.slice(0, 43) + '…' : l.header}</span>
                      <span className="ml-auto shrink-0 rounded bg-cyan-500/15 px-1.5 font-mono text-cyan-200">iteration {l.iter}</span>
                    </div>
                  ))}
                </div>
              )}
              {curFrame && (
                <div>
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Variables in {curFrame.func}()</div>
                  <VarTable vars={curFrame.vars} step={step} prev={prev} prevVars={prevFrame?.vars} />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2 text-xs">
                {(
                  [
                    ['Comparisons', step.counters.comparisons, 'text-amber-300'],
                    ['Swaps', step.counters.swaps, 'text-rose-300'],
                    ['Array writes', step.counters.writes, 'text-blue-300'],
                    ['Function calls', step.counters.calls, 'text-violet-300'],
                  ] as const
                ).map(([l, v, c]) => (
                  <div key={l} className="rounded-lg border border-slate-800 bg-slate-900/50 px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-500">{l}</div>
                    <div className={`font-mono text-lg font-semibold ${c}`}>{v}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <Empty text="Run or debug your program to see each execution step explained here." />
          ))}

        {tab === 'vars' &&
          (step ? (
            <div className="space-y-4">
              {[...step.frames].reverse().map((f, i) => {
                const pf = prev?.frames.find((x) => x.callId === f.callId);
                return (
                  <div key={f.callId}>
                    <div className={`mb-1 font-mono text-xs ${i === 0 ? 'text-sky-300' : 'text-slate-500'}`}>
                      {f.func}() {i === 0 ? '— current' : `— waiting at line ${f.line}`}
                    </div>
                    <VarTable vars={f.vars} step={step} prev={prev} prevVars={pf?.vars} />
                  </div>
                );
              })}
              {step.globals.length > 0 && (
                <div>
                  <div className="mb-1 font-mono text-xs text-slate-500">global</div>
                  <VarTable vars={step.globals} step={step} prev={prev} prevVars={prev?.globals} />
                </div>
              )}
            </div>
          ) : (
            <Empty text="Variables appear here once the program runs." />
          ))}

        {tab === 'stack' &&
          (step ? (
            <div className="space-y-2">
              <div className="text-xs text-slate-400">The call stack: the function on top is running; the ones below are paused, waiting for it to return.</div>
              {[...step.frames].reverse().map((f, i) => {
                const call = result!.calls.find((c) => c.id === f.callId);
                return (
                  <div key={f.callId} className={`rounded-lg border p-2.5 ${i === 0 ? 'border-sky-500/60 bg-sky-500/10' : 'border-slate-700 bg-slate-900/50'}`}>
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className={i === 0 ? 'text-sky-300' : 'text-slate-300'}>
                        {f.func}({call?.args ?? ''})
                      </span>
                      <span className="ml-auto text-[10px] text-slate-500">{i === 0 ? `running · line ${f.line}` : `paused at line ${f.line}`}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {f.vars.map((v) => (
                        <span key={v.name} className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {v.name}={valText(v.value, step.objects, 1)}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
              {step.frames.length === 0 && <Empty text="No function is running." />}
            </div>
          ) : (
            <Empty text="The call stack appears once the program runs." />
          ))}

        {tab === 'output' && (
          <div className="space-y-3">
            <div>
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Program output (up to this step)</div>
              <pre className="min-h-16 whitespace-pre-wrap rounded-lg border border-slate-800 bg-black/40 p-2.5 font-mono text-xs text-lime-200">
                {out.slice(0, out.length - newOut.length)}
                <span className="bg-lime-400/20">{newOut}</span>
                {!out && <span className="italic text-slate-600">(nothing printed yet)</span>}
              </pre>
            </div>
            <div>
              <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">Input you typed in the console</div>
              <pre className="whitespace-pre-wrap rounded-lg border border-slate-800 bg-black/30 p-2.5 font-mono text-xs text-slate-300">{(result?.input ?? input) || <span className="italic text-slate-600">(empty)</span>}</pre>
            </div>
            {step &&
              step.events.filter((e) => e.type === 'input').map((e, i) =>
                e.type === 'input' ? (
                  <div key={i} className="text-xs text-lime-300">
                    ← this step read <b>{e.text}</b> into <span className="font-mono">{e.target}</span>
                  </div>
                ) : null,
              )}
            {result && (
              <div className="text-[11px] text-slate-500">
                Executed {result.stats.ops.toLocaleString()} operations in {result.stats.ms} ms inside the sandboxed worker · {result.steps.length} recorded steps
                {result.truncated && ' (recording stopped at the step limit; execution continued to the end)'}
              </div>
            )}
          </div>
        )}

        {tab === 'history' &&
          (steps.length ? (
            <div ref={histRef} className="space-y-0.5">
              {hStart > 0 && <div className="py-1 text-center text-[10px] text-slate-600">… {hStart} earlier steps</div>}
              {steps.slice(hStart, hEnd).map((s) => (
                <button
                  key={s.index}
                  data-cur={s.index === stepIdx ? '1' : undefined}
                  onClick={() => setStepIdx(s.index)}
                  className={`flex w-full gap-2 rounded px-2 py-1 text-left text-xs ${s.index === stepIdx ? 'bg-sky-500/20 text-sky-100' : s.index < stepIdx ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-800'}`}
                >
                  <span className="w-9 shrink-0 text-right font-mono text-[10px] text-slate-500">{s.index + 1}</span>
                  <span className="w-8 shrink-0 font-mono text-[10px] text-slate-500">L{s.line}</span>
                  <span className={`truncate ${s.kind === 'error' ? 'text-rose-300' : ''}`}>{s.desc}</span>
                </button>
              ))}
              {hEnd < steps.length && <div className="py-1 text-center text-[10px] text-slate-600">… {steps.length - hEnd} later steps</div>}
            </div>
          ) : (
            <Empty text="The execution history lists every step. Click one to jump back in time." />
          ))}

        {tab === 'issues' && (
          <div className="space-y-3">
            {diagnostics.length === 0 && (
              <Empty text={result ? 'No problems found in this run. 🎉' : 'Errors and hints will be explained here after you run your code.'} />
            )}
            {[...diagnostics]
              .sort((a, b) => ['error', 'warning', 'success', 'info'].indexOf(a.severity) - ['error', 'warning', 'success', 'info'].indexOf(b.severity))
              .map((d, i) => (
                <IssueCard key={i} d={d} onGoto={onGoto} />
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="px-2 py-6 text-center text-xs text-slate-500">{text}</div>;
}
