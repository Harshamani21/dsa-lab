/*
 * WHAT THIS FILE DOES
 *   The code editor panel (Monaco, the editor used by VS Code).
 *
 * HOW IT WORKS
 *   - Shows the code with highlighting for the chosen language.
 *   - Highlights the line and the exact expression of the current step, and marks
 *     error lines with red squiggles and gutter icons from the diagnostics.
 *   - Ctrl/Cmd+Enter runs the program and F10 steps, even while typing.
 *   - Gives App a small handle (reveal a line, format the code) through handleRef.
 */
import { useEffect, useRef } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { Diagnostic, SrcLoc } from '../engine/types';
import { monaco } from '../lib/monaco';

type Ed = Parameters<OnMount>[0];

export interface EditorHandle {
  reveal(line: number): void;
  format(): void;
}

export default function CodeEditor({
  code, onChange, line, loc, isError, diagnostics, handleRef, onRun, onStep, language = 'cpp',
}: {
  language?: string;
  code: string;
  onChange: (c: string) => void;
  line: number | null;
  loc?: SrcLoc;
  isError: boolean;
  diagnostics: Diagnostic[];
  handleRef: React.MutableRefObject<EditorHandle | null>;
  onRun: () => void;
  onStep: () => void;
}) {
  const edRef = useRef<Ed | null>(null);
  const decoRef = useRef<ReturnType<Ed['createDecorationsCollection']> | null>(null);
  const cb = useRef({ onRun, onStep });
  cb.current = { onRun, onStep };

  const onMount: OnMount = (ed) => {
    edRef.current = ed;
    decoRef.current = ed.createDecorationsCollection([]);
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => cb.current.onRun());
    ed.addCommand(monaco.KeyCode.F10, () => cb.current.onStep());
    handleRef.current = {
      reveal(l: number) {
        ed.revealLineInCenterIfOutsideViewport(l);
        ed.setPosition({ lineNumber: l, column: 1 });
        ed.focus();
      },
      format() {
        ed.getAction('editor.action.formatDocument')?.run();
      },
    };
  };

  // current-line + error decorations
  useEffect(() => {
    const ed = edRef.current;
    if (!ed || !decoRef.current) return;
    const decos: Parameters<Ed['createDecorationsCollection']>[0] = [];
    for (const d of diagnostics) {
      if (!d.line || (d.severity !== 'error' && d.severity !== 'warning')) continue;
      decos.push({
        range: new monaco.Range(d.line, 1, d.line, 1),
        options: { isWholeLine: true, className: d.severity === 'error' ? 'err-line' : undefined, glyphMarginClassName: d.severity === 'error' ? 'err-glyph' : 'warn-glyph', glyphMarginHoverMessage: { value: d.title } },
      });
    }
    if (line) {
      decos.push({ range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, className: isError ? 'err-line' : 'cur-line', glyphMarginClassName: isError ? 'err-glyph' : 'cur-glyph' } });
      if (loc && !isError && (loc.endLine > loc.line || loc.endCol > loc.col)) {
        decos.push({ range: new monaco.Range(loc.line, loc.col, loc.endLine, loc.endCol), options: { inlineClassName: 'cur-range' } });
      }
      ed.revealLineInCenterIfOutsideViewport(line);
    }
    decoRef.current.set(decos);
  }, [line, loc, isError, diagnostics]);

  // squiggly markers
  useEffect(() => {
    const model = edRef.current?.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(
      model,
      'dsa-lab',
      diagnostics
        .filter((d) => d.line && d.severity !== 'success' && d.severity !== 'info')
        .map((d) => {
          const maxCol = model.getLineMaxColumn(Math.min(d.line!, model.getLineCount()));
          return {
            severity: d.severity === 'error' ? monaco.MarkerSeverity.Error : monaco.MarkerSeverity.Warning,
            message: `${d.title}${d.hint ? `\n💡 ${d.hint}` : ''}`,
            startLineNumber: d.line!,
            endLineNumber: d.line!,
            startColumn: d.col ?? 1,
            endColumn: d.endCol && d.col ? Math.max(d.endCol, d.col + 1) : maxCol,
          };
        }),
    );
  }, [diagnostics, code]);

  return (
    <Editor
      language={language}
      theme="dsa-dark"
      value={code}
      onChange={(v) => onChange(v ?? '')}
      onMount={onMount}
      options={{
        fontSize: 14,
        fontFamily: 'JetBrains Mono, Fira Code, Menlo, monospace',
        fontLigatures: true,
        minimap: { enabled: false },
        glyphMargin: true,
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: 4,
        autoIndent: 'full',
        autoClosingBrackets: 'always',
        bracketPairColorization: { enabled: true },
        guides: { bracketPairs: true, indentation: true },
        formatOnPaste: false,
        renderLineHighlight: 'line',
        smoothScrolling: true,
        padding: { top: 10 },
        fixedOverflowWidgets: true,
      }}
    />
  );
}
