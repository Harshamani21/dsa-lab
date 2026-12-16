/*
 * WHAT THIS FILE DOES
 *   Sets up the Monaco code editor: loads it from the app's own files (no CDN),
 *   registers the C++, Java and Python languages, and defines the dark theme.
 *
 * HOW IT WORKS
 *   - Monaco needs a background worker for editing features; getWorker creates it
 *     from lib/editor.worker.ts.
 *   - loader.config({ monaco }) tells the React wrapper to use this local copy.
 *   - A "Format document" action re-indents C++, C and Java code using format.ts.
 */
import * as monaco from '@monaco-esm/editor/editor.api.js';
import '@monaco-esm/languages/definitions/cpp/register.js';
import '@monaco-esm/languages/definitions/python/register.js';
import '@monaco-esm/languages/definitions/java/register.js';
import EditorWorker from './editor.worker.ts?worker';
import { loader } from '@monaco-editor/react';

(self as unknown as { MonacoEnvironment: unknown }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

monaco.editor.defineTheme('dsa-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'keyword', foreground: 'c792ea' },
    { token: 'number', foreground: 'f78c6c' },
    { token: 'string', foreground: 'c3e88d' },
    { token: 'comment', foreground: '637777', fontStyle: 'italic' },
    { token: 'type', foreground: '82aaff' },
    { token: 'identifier', foreground: 'd6deeb' },
    { token: 'delimiter', foreground: '89ddff' },
  ],
  colors: {
    'editor.background': '#0b1120',
    'editor.lineHighlightBackground': '#111a2e',
    'editorLineNumber.foreground': '#3b4a66',
    'editorLineNumber.activeForeground': '#94a3b8',
    'editorGutter.background': '#0b1120',
    'editor.selectionBackground': '#1e3a5f',
    'editorIndentGuide.background1': '#1a2438',
  },
});

loader.config({ monaco });
export { monaco };

// "Format document" for C++: re-indent by brace depth (see format.ts)
import { formatCpp } from './format';
for (const id of ['cpp', 'java'])
  monaco.languages.registerDocumentFormattingEditProvider(id, {
    provideDocumentFormattingEdits(model) {
      return [{ range: model.getFullModelRange(), text: formatCpp(model.getValue()) }];
    },
  });
