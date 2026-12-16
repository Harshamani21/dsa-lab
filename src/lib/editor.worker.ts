/*
 * WHAT THIS FILE DOES
 *   Starts Monaco's own background worker (used for editor features such as
 *   keeping the text model in sync). It has nothing to do with running user code.
 *
 * HOW IT WORKS
 *   Importing Monaco's worker file is enough: Vite bundles it as a separate worker
 *   that lib/monaco.ts creates when the editor asks for it.
 */
import '@monaco-esm/editor/editor.worker.js';
