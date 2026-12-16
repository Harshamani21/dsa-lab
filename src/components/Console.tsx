/*
 * WHAT THIS FILE DOES
 *   The interactive console under the editor: shows what the program printed and
 *   lets the user type input when the program asks for it (cin, scanf, Scanner,
 *   input()).
 *
 * HOW IT WORKS
 *   - The input line is only enabled while the program is waiting for input.
 *   - Each typed line is remembered with the output position where it was typed
 *     (an "Echo"), so prompts and answers are shown in order, like a real terminal.
 *   - Enter submits the line; EOF tells the program there is no more input; the
 *     "Try" button types a lesson's example input in one click.
 */
import { useEffect, useRef, useState } from 'react';

export interface Echo {
  /** position in the program output where the user typed this line */
  pos: number;
  text: string;
}

/**
 * Interactive terminal: shows what the program printed and, when the program reads input
 * (cin / scanf / Scanner / input()), pauses and asks the user to type it right here.
 */
export default function Console({
  output, echoes, awaiting, running, finished, sample, readCall, onSubmit, onEOF, onClear,
}: {
  output: string;
  echoes: Echo[];
  awaiting: string | null;
  running: boolean;
  finished: boolean;
  sample?: string;
  readCall: string;
  onSubmit: (line: string) => void;
  onEOF: () => void;
  onClear: () => void;
}) {
  const [line, setLine] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (awaiting && !running) inputRef.current?.focus();
  }, [awaiting, running]);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [output, echoes, awaiting]);

  // interleave program output with the lines the user typed
  const parts: { text: string; typed?: boolean }[] = [];
  let at = 0;
  for (const e of echoes) {
    const p = Math.min(e.pos, output.length);
    if (p > at) parts.push({ text: output.slice(at, p) });
    parts.push({ text: e.text + '\n', typed: true });
    at = Math.max(at, p);
  }
  if (at < output.length) parts.push({ text: output.slice(at) });

  const submit = () => {
    if (!awaiting || running) return;
    onSubmit(line);
    setLine('');
  };

  const sampleLines = sample?.trim() ? sample.trim() : '';

  return (
    <div className="flex h-full flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-xs leading-5">
        {parts.length === 0 && !awaiting && (
          <div className="italic text-slate-600">
            {running ? 'Running…' : `Press ▶ Run. When the program reads input (${readCall}) it pauses here and waits for you to type it.`}
          </div>
        )}
        <pre className="whitespace-pre-wrap break-words">
          {parts.map((p, i) =>
            p.typed ? (
              <span key={i} className="text-sky-300">
                {p.text}
              </span>
            ) : (
              <span key={i} className="text-lime-200">
                {p.text}
              </span>
            ),
          )}
        </pre>
        {finished && !awaiting && parts.length > 0 && <div className="mt-1 text-[10px] text-slate-600">— program finished —</div>}
      </div>
      <form
        className={`flex items-center gap-2 border-t px-2 py-1.5 ${awaiting ? 'border-sky-500/60 bg-sky-500/5' : 'border-slate-800'}`}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <span className={`font-mono text-xs ${awaiting ? 'animate-pulse text-sky-300' : 'text-slate-600'}`}>›</span>
        <input
          ref={inputRef}
          value={line}
          onChange={(e) => setLine(e.target.value)}
          disabled={!awaiting || running}
          placeholder={awaiting ? `Type a value for ${awaiting} and press Enter` : running ? 'Running…' : 'Input is enabled when the program asks for it'}
          className="min-w-0 flex-1 bg-transparent font-mono text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none disabled:cursor-not-allowed"
          aria-label="Program input"
        />
        {awaiting && !running && (
          <>
            <button type="submit" className="rounded bg-sky-500 px-2 py-0.5 text-[11px] font-medium text-slate-950 hover:bg-sky-400">
              Enter ⏎
            </button>
            {sampleLines && echoes.length === 0 && (
              <button
                type="button"
                onClick={() => onSubmit(sampleLines)}
                className="hidden rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400 hover:border-slate-500 hover:text-slate-200 sm:block"
                title={`Type the lesson's example input: ${sampleLines.replace(/\n/g, ' ⏎ ')}`}
              >
                Try: {sampleLines.replace(/\n/g, ' ⏎ ').slice(0, 18)}
              </button>
            )}
            <button
              type="button"
              onClick={onEOF}
              className="rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-400 hover:border-slate-500 hover:text-slate-200"
              title="Signal end of input (Ctrl+D): the program sees that there is no more input"
            >
              EOF
            </button>
          </>
        )}
        {!awaiting && parts.length > 0 && !running && (
          <button type="button" onClick={onClear} className="text-[11px] text-slate-500 hover:text-slate-300">
            clear
          </button>
        )}
      </form>
    </div>
  );
}
