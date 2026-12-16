/// <reference types="vite/client" />
/*
 * WHAT THIS FILE DOES
 *   Type declarations only (no code runs). They tell TypeScript about Vite features
 *   and about the Monaco editor files that are imported by path.
 *
 * HOW IT WORKS
 *   Monaco's language files have no type information of their own, so each one is
 *   declared here as a module; otherwise TypeScript would refuse the imports.
 */
declare module '@monaco-esm/editor/editor.api.js' {
  export * from 'monaco-editor';
}
declare module '@monaco-esm/languages/definitions/cpp/register.js';
declare module '@monaco-esm/editor/editor.worker.js';

declare module '@monaco-esm/languages/definitions/python/register.js';
declare module '@monaco-esm/languages/definitions/java/register.js';
