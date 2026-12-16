/*
 * WHAT THIS FILE DOES
 *   The main screen of DSA Lab. It puts the three panels together (code editor,
 *   live visualization, learning panel), holds the app's state, and wires the
 *   buttons, keyboard shortcuts and console to the execution engine.
 *
 * HOW IT WORKS
 *   - State: the chosen language and lesson, the code, the last run's result
 *     (a list of recorded steps), which step is on screen, and play/pause.
 *   - Run / Debug: execute() sends the code to a sandboxed worker (engine/runner.ts).
 *     The worker returns a RunResult: every step of the program with a snapshot of
 *     all variables and arrays. Playing the animation just moves stepIdx forward.
 *   - Console input: there is no input box. If the program reads input that has not
 *     been typed yet, the engine stops and reports `needsInput`. The console asks the
 *     user, the typed line is added to the input, and the program runs again from the
 *     start with it. Runs are deterministic, so the replay matches exactly.
 *   - After a finished run, the lesson's check (lessons/checks.ts) looks at the trace
 *     and adds "correct" or "here is your mistake" messages.
 *   - Drafts, snippets and the last language/lesson are kept in the browser's
 *     localStorage (lib/storage.ts).
 *   - Small components at the bottom: Btn (toolbar button), DebugBar (play, step,
 *     timeline, speed), Sidebar (lesson list) and SnippetsModal (save/load code).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CodeEditor, { type EditorHandle } from './components/CodeEditor';
import Visualizer from './components/Visualizer';
import LearnPanel, { type Tab } from './components/LearnPanel';
import Console, { type Echo } from './components/Console';
import { runInSandbox } from './engine/runner';
import type { Diagnostic, RunResult } from './engine/types';
import { TOPICS, PLAYGROUND_CODE, findLesson, hasVariant, lessonCode, type Lesson } from './lessons';
import { PLAYGROUNDS } from './lessons/variants';
import { runCheck } from './lessons/checks';
import { clearDraft, loadDraft, loadSnippets, safeGet, safeSet, saveDraft, saveSnippets, type Snippet } from './lib/storage';
import type { Lang } from './languages/cpp/ast';

const PLAYGROUND = 'playground';
const SPEEDS = [1600, 1000, 650, 400, 220, 110, 40];

const LANGS: { id: Lang; name: string; monaco: string; read: string; file: string }[] = [
  { id: 'cpp', name: 'C++', monaco: 'cpp', read: 'cin >> x', file: 'main.cpp' },
  { id: 'c', name: 'C', monaco: 'cpp', read: 'scanf', file: 'main.c' },
  { id: 'java', name: 'Java', monaco: 'java', read: 'Scanner', file: 'Main.java' },
  { id: 'python', name: 'Python', monaco: 'python', read: 'input()', file: 'main.py' },
];
const langInfo = (l: Lang) => LANGS.find((x) => x.id === l) ?? LANGS[0];

function originalOf(id: string, lang: Lang): { code: string; input: string; ported: boolean } {
  const f = findLesson(id);
  if (f) {
    const v = lessonCode(f.lesson, lang);
    return { code: v.code, input: v.input ?? '', ported: v.ported };
  }
  return { code: lang === 'cpp' ? PLAYGROUND_CODE : PLAYGROUNDS[lang], input: '5\n4 1 3 9 7', ported: true };
}
const draftKey = (id: string, lang: Lang) => (lang === 'cpp' ? id : `${id}@${lang}`);

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const l = safeGet('dsa-lab:lang') as Lang;
    return LANGS.some((x) => x.id === l) ? l : 'cpp';
  });
  const [lessonId, setLessonId] = useState<string>(() => safeGet('dsa-lab:lesson') ?? 'bubble-sort');
  const initial = loadDraft(draftKey(lessonId, lang)) ?? originalOf(lessonId, lang);
  const [code, setCode] = useState(initial.code);
  /** everything typed into the console during the current run (replayed on every re-execution) */
  const [input, setInput] = useState('');
  const [echoes, setEchoes] = useState<Echo[]>([]);
  const [awaiting, setAwaiting] = useState<string | null>(null);
  const runMode = useRef<'run' | 'debug'>('run');
  const [result, setResult] = useState<RunResult | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(3);
  const [running, setRunning] = useState(false);
  const [stale, setStale] = useState(false);
  const [tab, setTab] = useState<Tab>(findLesson(lessonId) ? 'lesson' : 'step');
  const [sidebar, setSidebar] = useState(false);
  const [snipOpen, setSnipOpen] = useState(false);
  const [showConsole, setShowConsole] = useState(true);
  const [resetArmed, setResetArmed] = useState(false);
  const editorRef = useRef<EditorHandle | null>(null);
  const pendingIssuesTab = useRef(false);

  const found = findLesson(lessonId);
  const lesson: Lesson | null = found?.lesson ?? null;
  const steps = result?.steps ?? [];
  const step = steps[Math.min(stepIdx, steps.length - 1)];
  const orig = originalOf(lessonId, lang);
  const modified = code !== orig.code;

  // autosave draft
  useEffect(() => {
    const t = setTimeout(() => {
      if (modified) saveDraft(draftKey(lessonId, lang), code, '');
      safeSet('dsa-lab:lesson', lessonId);
      safeSet('dsa-lab:lang', lang);
    }, 400);
    return () => clearTimeout(t);
  }, [code, lessonId, lang, modified]);

  const clearRun = () => {
    setResult(null);
    setDiagnostics([]);
    setStepIdx(0);
    setPlaying(false);
    setStale(false);
    setInput('');
    setEchoes([]);
    setAwaiting(null);
  };

  const load = (id: string, l: Lang) => {
    const d = loadDraft(draftKey(id, l)) ?? originalOf(id, l);
    setLessonId(id);
    setLang(l);
    setCode(d.code);
    clearRun();
  };

  const selectLesson = (id: string) => {
    load(id, lang);
    setTab(findLesson(id) ? 'lesson' : 'step');
    setSidebar(false);
  };

  const selectLang = (l: Lang) => {
    if (l === lang) return;
    if (modified) saveDraft(draftKey(lessonId, lang), code, '');
    load(lessonId, l);
  };

  /**
   * Run the program with everything typed so far. If it reads more input than that,
   * the engine pauses (result.needsInput) and the console asks the user for the next line;
   * the program is then re-executed deterministically with the extra line.
   */
  const execute = useCallback(
    async (mode: 'run' | 'debug', stdin = '', echoList: Echo[] = []) => {
      runMode.current = mode;
      setPlaying(false);
      setRunning(true);
      setInput(stdin);
      setEchoes(echoList);
      setShowConsole(true);
      const r = await runInSandbox(code, stdin, lang, true);
      if (r.needsInput) {
        setResult(r);
        setDiagnostics(r.diagnostics.filter((d) => d.severity !== 'error'));
        setAwaiting(r.needsInput.target);
        setStale(false);
        setRunning(false);
        setStepIdx(Math.max(0, r.steps.length - 1));
        return;
      }
      setAwaiting(null);
      const diags = [...r.diagnostics];
      if (lesson?.check) {
        const c = runCheck(lesson.check, r);
        if (c) diags.push(c);
      }
      setResult(r);
      setDiagnostics(diags);
      setStale(false);
      setRunning(false);
      setStepIdx(0);
      const hasErr = diags.some((d) => d.severity === 'error');
      if (r.steps.length === 0) {
        setTab('issues');
        const first = diags.find((d) => d.severity === 'error' && d.line);
        if (first?.line) editorRef.current?.reveal(first.line);
        return;
      }
      pendingIssuesTab.current = hasErr || diags.some((d) => d.severity === 'success' || d.severity === 'warning');
      if (mode === 'run') {
        setPlaying(true);
        if (tab === 'lesson' || tab === 'issues') setTab('step');
      } else setTab('step');
    },
    [code, lang, lesson, tab],
  );

  const submitLine = (line: string) => {
    if (!result) return;
    const echo: Echo = { pos: result.output.length, text: line };
    execute(runMode.current, input + line + '\n', [...echoes, echo]);
  };
  const sendEOF = async () => {
    // no more input: run once more in non-interactive mode, so reading past the end behaves like end-of-file
    setRunning(true);
    const r = await runInSandbox(code, input, lang, false);
    setAwaiting(null);
    setEchoes((e) => [...e, { pos: result?.output.length ?? 0, text: '^D (end of input)' }]);
    setResult(r);
    setDiagnostics(r.diagnostics);
    setRunning(false);
    setStepIdx(0);
    if (runMode.current === 'run' && r.steps.length) setPlaying(true);
  };

  // playback
  useEffect(() => {
    if (!playing || !result) return;
    if (stepIdx >= result.steps.length - 1) {
      setPlaying(false);
      if (pendingIssuesTab.current) {
        pendingIssuesTab.current = false;
        setTab('issues');
      }
      return;
    }
    const t = setTimeout(() => setStepIdx((i) => Math.min(i + 1, result.steps.length - 1)), SPEEDS[speedIdx]);
    return () => clearTimeout(t);
  }, [playing, stepIdx, result, speedIdx]);

  const stepForward = useCallback(() => {
    if (!result || stale) {
      execute('debug');
      return;
    }
    if (awaiting) return;
    setPlaying(false);
    setStepIdx((i) => {
      const n = Math.min(i + 1, result.steps.length - 1);
      if (n === result.steps.length - 1 && pendingIssuesTab.current) {
        pendingIssuesTab.current = false;
        setTimeout(() => setTab('issues'), 0);
      }
      return n;
    });
  }, [result, stale, execute]);
  const stepBack = useCallback(() => {
    setPlaying(false);
    setStepIdx((i) => Math.max(0, i - 1));
  }, []);

  // global shortcuts (outside the editor)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.('.monaco-editor, input, textarea')) return;
      if ((e.key === 'F10' && !e.shiftKey) || e.key === 'ArrowRight') {
        e.preventDefault();
        stepForward();
      } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBack();
      } else if (e.key === ' ' && result && !awaiting) {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        execute('run');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepForward, stepBack, execute, result]);

  const onCodeChange = (c: string) => {
    setCode(c);
    if (result) {
      setStale(true);
      setPlaying(false);
      setAwaiting(null);
    }
  };

  const reset = () => {
    // two-click confirmation (browser confirm() dialogs are blocked when the site is embedded)
    if (modified && !resetArmed) {
      setResetArmed(true);
      setTimeout(() => setResetArmed(false), 3500);
      return;
    }
    setResetArmed(false);
    const o = originalOf(lessonId, lang);
    clearDraft(draftKey(lessonId, lang));
    setCode(o.code);
    clearRun();
  };

  const onGoto = (d: Diagnostic) => {
    if (d.line) editorRef.current?.reveal(d.line);
    if (d.stepIndex !== undefined && result && !stale) {
      setPlaying(false);
      setStepIdx(d.stepIndex);
    }
  };

  const errorLines = useMemo(() => diagnostics, [diagnostics]);
  const showStepLine = result && !stale && step;
  const errCount = diagnostics.filter((d) => d.severity === 'error').length;
  const success = diagnostics.find((d) => d.severity === 'success');

  return (
    <div className="flex h-full flex-col bg-[#060b16]">
      {/* header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-slate-800 bg-slate-950 px-3 py-2">
        <button onClick={() => setSidebar(true)} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-sm text-slate-300 hover:border-sky-500 hover:text-sky-300" title="Topics & lessons">
          ☰ <span className="hidden sm:inline">Topics</span>
        </button>
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-violet-500 text-sm font-black text-slate-950">λ</div>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-slate-100">DSA Lab</div>
            <div className="hidden text-[10px] text-slate-500 sm:block">write code · watch it run · fix it yourself</div>
          </div>
        </div>
        <div className="mx-2 hidden h-6 w-px bg-slate-800 md:block" />
        <div className="hidden min-w-0 items-center gap-2 text-sm md:flex">
          <span className="text-slate-500">{found ? found.topic.title : 'Playground'}</span>
          {found && <span className="text-slate-600">/</span>}
          {lesson && <span className="truncate font-medium text-slate-200">{lesson.title}</span>}
          {lesson?.challenge && <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">DEBUG</span>}
          {modified && <span className="text-[10px] text-amber-400/80">● edited</span>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {success && !stale && <span className="hidden rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-300 lg:inline">✔ {success.title}</span>}
          {errCount > 0 && !stale && (
            <button onClick={() => setTab('issues')} className="rounded-full bg-rose-500/15 px-2.5 py-1 text-xs text-rose-300">
              ✖ {errCount} issue{errCount > 1 ? 's' : ''}
            </button>
          )}
          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5" role="radiogroup" aria-label="Programming language">
            {LANGS.map((l) => (
              <button
                key={l.id}
                role="radio"
                aria-checked={lang === l.id}
                onClick={() => selectLang(l.id)}
                disabled={running}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${lang === l.id ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-slate-100'}`}
                title={`Write and run ${l.name}`}
              >
                {l.name}
              </button>
            ))}
          </div>
          <span className="hidden rounded border border-slate-800 px-2 py-1 text-[10px] text-slate-500 2xl:inline" title={`Your code runs in an isolated Web Worker using a tracing ${langInfo(lang).name} interpreter (supported subset).`}>
            sandboxed tracer
          </span>
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-px overflow-auto bg-slate-800 md:grid-cols-2 md:grid-rows-[minmax(0,1fr)_minmax(300px,40%)] md:overflow-hidden xl:grid-cols-[minmax(380px,35%)_minmax(0,1fr)_minmax(330px,25%)] xl:grid-rows-1">
        {/* editor */}
        <section className="flex min-h-[520px] flex-col bg-[#0b1120] md:min-h-0">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 px-2 py-1.5">
            <Btn primary onClick={() => execute('run')} disabled={running} title="Run & animate (Ctrl/Cmd+Enter)">
              {running ? '⏳ Running…' : '▶ Run'}
            </Btn>
            <Btn onClick={() => execute('debug')} disabled={running} title="Execute and pause at the first step">
              🐞 Debug
            </Btn>
            <Btn onClick={stepForward} disabled={running} title="Execute one step (F10 / →)">
              ⤼ Step
            </Btn>
            <Btn onClick={reset} title="Restore the original code (your edits are lost)">
              {resetArmed ? '↺ Click again to reset' : '↺ Reset'}
            </Btn>
            <div className="ml-auto flex gap-1.5">
              <Btn onClick={() => editorRef.current?.format()} title="Re-indent code">
                ⌥ Format
              </Btn>
              <Btn onClick={() => setSnipOpen(true)} title="Save / load snippets (stored locally in your browser)">
                💾 Snippets
              </Btn>
            </div>
          </div>
          {!orig.ported && (
            <div className="border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
              This lesson has no {langInfo(lang).name} starter yet — write your own version here, or{' '}
              <button className="underline" onClick={() => selectLang('cpp')}>
                open it in C++
              </button>
              .
            </div>
          )}
          <div className="min-h-0 flex-1">
            <CodeEditor
              language={langInfo(lang).monaco}
              code={code}
              onChange={onCodeChange}
              line={showStepLine ? step.line : null}
              loc={showStepLine ? step.loc : undefined}
              isError={!!showStepLine && step.kind === 'error'}
              diagnostics={stale ? [] : errorLines}
              handleRef={editorRef}
              onRun={() => execute('run')}
              onStep={stepForward}
            />
          </div>
          <div className={`flex flex-col border-t ${awaiting ? 'border-sky-500/70' : 'border-slate-800'}`}>
            <button onClick={() => setShowConsole((v) => !v)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-400 hover:text-slate-200">
              <span>{showConsole ? '▾' : '▸'}</span> Console
              {awaiting && !stale ? (
                <span className="animate-pulse rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">waiting for input → {awaiting}</span>
              ) : (
                <span className="text-[10px] text-slate-600">program output · type input when the program asks</span>
              )}
            </button>
            {showConsole && (
              <div className="h-44 bg-black/30">
                <Console
                  output={result && !stale ? result.output : ''}
                  echoes={stale ? [] : echoes}
                  awaiting={stale ? null : awaiting}
                  running={running}
                  finished={!!result && !stale && !awaiting}
                  sample={orig.input}
                  readCall={langInfo(lang).read}
                  onSubmit={submitLine}
                  onEOF={sendEOF}
                  onClear={clearRun}
                />
              </div>
            )}
          </div>
        </section>

        {/* visualization */}
        <section className="flex min-h-[460px] min-w-0 flex-col bg-[#070d1a] md:min-h-0">
          <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2 text-xs">
            <span className="font-semibold text-slate-200">Live visualization</span>
            <span className="text-slate-500">generated from your program's execution</span>
          </div>
          <div className="min-h-0 flex-1">
            <Visualizer result={result} stepIdx={stepIdx} stale={stale} />
          </div>
          <DebugBar
            total={steps.length}
            stepIdx={stepIdx}
            setStepIdx={(i) => {
              setPlaying(false);
              setStepIdx(i);
            }}
            playing={playing}
            setPlaying={(p) => {
              if (p && (!result || stale)) {
                execute('run');
                return;
              }
              if (p && stepIdx >= steps.length - 1) setStepIdx(0);
              setPlaying(p);
            }}
            onBack={stepBack}
            onForward={stepForward}
            speedIdx={speedIdx}
            setSpeedIdx={setSpeedIdx}
            disabled={running}
          />
        </section>

        {/* learning panel */}
        <section className="min-h-[420px] min-w-0 bg-[#0a0f1c] md:col-span-2 md:min-h-0 xl:col-span-1">
          <LearnPanel tab={tab} setTab={setTab} result={result} stepIdx={stepIdx} setStepIdx={(i) => { setPlaying(false); setStepIdx(i); }} diagnostics={diagnostics} lesson={lesson} onGoto={onGoto} input={input} />
        </section>
      </main>

      {sidebar && <Sidebar current={lessonId} lang={lang} onPick={selectLesson} onClose={() => setSidebar(false)} />}
      {snipOpen && (
        <SnippetsModal
          code={code}
          lang={lang}
          onClose={() => setSnipOpen(false)}
          onLoad={(s) => {
            if (s.lang && s.lang !== lang) setLang(s.lang as Lang);
            setCode(s.code);
            clearRun();
            setSnipOpen(false);
          }}
        />
      )}
    </div>
  );
}

function Btn({ children, primary, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      {...p}
      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
        primary ? 'bg-sky-500 text-slate-950 hover:bg-sky-400' : 'border border-slate-700 text-slate-300 hover:border-slate-500 hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function DebugBar({
  total, stepIdx, setStepIdx, playing, setPlaying, onBack, onForward, speedIdx, setSpeedIdx, disabled,
}: {
  total: number;
  stepIdx: number;
  setStepIdx: (i: number) => void;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  onBack: () => void;
  onForward: () => void;
  speedIdx: number;
  setSpeedIdx: (i: number) => void;
  disabled: boolean;
}) {
  const has = total > 0;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-800 bg-slate-950/80 px-3 py-2">
      <div className="flex items-center gap-0.5">
        <IB onClick={() => setStepIdx(0)} disabled={!has || disabled} title="Restart (go to first step)">⏮</IB>
        <IB onClick={onBack} disabled={!has || stepIdx === 0 || disabled} title="Step backward (←)">◀</IB>
        <button
          onClick={() => setPlaying(!playing)}
          disabled={disabled}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-500 text-slate-950 hover:bg-sky-400 disabled:opacity-40"
          title={playing ? 'Pause (space)' : 'Play (space)'}
        >
          {playing ? '❚❚' : '▶'}
        </button>
        <IB onClick={onForward} disabled={disabled || (has && stepIdx >= total - 1)} title="Step forward (→ / F10)">▶|</IB>
        <IB onClick={() => setStepIdx(total - 1)} disabled={!has || disabled} title="Jump to the last step">⏭</IB>
      </div>
      <input
        type="range"
        min={0}
        max={Math.max(0, total - 1)}
        value={stepIdx}
        onChange={(e) => setStepIdx(Number(e.target.value))}
        disabled={!has}
        className="min-w-24 flex-1"
        aria-label="Execution timeline"
      />
      <span className="w-24 text-right font-mono text-[11px] text-slate-400">{has ? `${stepIdx + 1} / ${total}` : '— / —'}</span>
      <label className="flex items-center gap-1.5 text-[11px] text-slate-500">
        🐢
        <input type="range" min={0} max={SPEEDS.length - 1} value={speedIdx} onChange={(e) => setSpeedIdx(Number(e.target.value))} className="w-20" aria-label="Speed" />
        🐇
      </label>
    </div>
  );
}

function IB({ children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p} className="flex h-8 w-8 items-center justify-center rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-30">
      {children}
    </button>
  );
}

function Sidebar({ current, lang, onPick, onClose }: { current: string; lang: Lang; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex" onClick={onClose}>
      <div className="anim-in h-full w-80 max-w-[90vw] overflow-auto border-r border-slate-800 bg-slate-950 p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-sm font-semibold text-slate-100">DSA modules</div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
        </div>
        <button
          onClick={() => onPick(PLAYGROUND)}
          className={`mb-3 w-full rounded-lg border px-3 py-2 text-left text-sm ${current === PLAYGROUND ? 'border-sky-500 bg-sky-500/10 text-sky-200' : 'border-slate-800 text-slate-300 hover:border-slate-600'}`}
        >
          ✎ Playground <span className="block text-[11px] text-slate-500">Write any program from scratch</span>
        </button>
        {TOPICS.map((t) => (
          <div key={t.id} className="mb-3">
            <div className="mb-1 flex items-center gap-2 px-1">
              <span className="w-5 text-center text-slate-400">{t.icon}</span>
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">{t.title}</span>
              {t.status !== 'ready' && (
                <span className={`rounded px-1 text-[9px] font-bold ${t.status === 'beta' ? 'bg-violet-500/20 text-violet-300' : 'bg-slate-700 text-slate-400'}`}>
                  {t.status === 'beta' ? 'BETA' : 'PLANNED'}
                </span>
              )}
            </div>
            {t.lessons.length === 0 && <div className="px-8 text-[11px] text-slate-600">{t.blurb}</div>}
            {t.lessons.map((l) => (
              <button
                key={l.id}
                onClick={() => onPick(l.id)}
                className={`flex w-full items-center gap-2 rounded-md py-1.5 pl-8 pr-2 text-left text-[13px] ${current === l.id ? 'bg-sky-500/15 text-sky-200' : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'}`}
              >
                <span className={`truncate ${hasVariant(l, lang) ? '' : 'opacity-50'}`} title={hasVariant(l, lang) ? undefined : 'Starter code available in C++ only'}>
                  {l.title}
                </span>
                {l.challenge && <span className="ml-auto shrink-0 text-[10px] text-rose-400">🐞</span>}
                {loadDraft(draftKey(l.id, lang)) && <span className="shrink-0 text-[10px] text-amber-400" title="You have edits saved">●</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="flex-1 bg-black/50" />
    </div>
  );
}

function SnippetsModal({ code, lang, onClose, onLoad }: { code: string; lang: Lang; onClose: () => void; onLoad: (s: Snippet) => void }) {
  const [list, setList] = useState<Snippet[]>(loadSnippets);
  const [armed, setArmed] = useState<string | null>(null);
  const [name, setName] = useState('');
  const update = (l: Snippet[]) => {
    setList(l);
    saveSnippets(l);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="anim-in w-full max-w-lg rounded-xl border border-slate-700 bg-slate-950 p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="font-semibold text-slate-100">Saved snippets</div>
          <button onClick={onClose} className="text-slate-400 hover:text-white">✕</button>
        </div>
        <form
          className="mb-4 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const nm = name.trim() || `Snippet ${new Date().toLocaleString()}`;
            update([{ id: crypto.randomUUID(), name: nm, code, input: '', lang, savedAt: Date.now() }, ...list]);
            setName('');
          }}
        >
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name for the current code…" className="flex-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-200 focus:border-sky-500 focus:outline-none" />
          <button className="rounded-md bg-sky-500 px-3 py-1.5 text-sm font-medium text-slate-950 hover:bg-sky-400">Save current</button>
        </form>
        <div className="max-h-80 space-y-1.5 overflow-auto">
          {list.length === 0 && <div className="py-6 text-center text-xs text-slate-500">No snippets yet. They are stored only in this browser (localStorage).</div>}
          {list.map((s) => (
            <div key={s.id} className="flex items-center gap-2 rounded-lg border border-slate-800 px-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-slate-200">{s.name}</div>
                <div className="text-[10px] text-slate-500">{langInfo((s.lang as Lang) ?? 'cpp').name} · {new Date(s.savedAt).toLocaleString()} · {s.code.split('\n').length} lines</div>
              </div>
              <button onClick={() => onLoad(s)} className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-sky-500 hover:text-sky-300">Load</button>
              <button
                onClick={() => {
                  if (armed === s.id) update(list.filter((x) => x.id !== s.id));
                  else setArmed(s.id);
                }}
                className="rounded border border-slate-700 px-2 py-1 text-xs text-slate-400 hover:border-rose-500 hover:text-rose-300"
              >
                {armed === s.id ? 'Confirm delete' : 'Delete'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
