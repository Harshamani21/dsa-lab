/*
 * WHAT THIS FILE DOES
 *   Settings for Vite, the tool that runs the development server (`npm run dev`) and
 *   builds the website (`npm run build`).
 *
 * HOW IT WORKS
 *   - base './' makes every file path relative, so the built site works from any
 *     folder or address, such as GitHub Pages at /dsa-lab/.
 *   - The React and Tailwind plugins are enabled.
 *   - '@monaco-esm' is a shortcut path to the Monaco editor's source files.
 *   - Workers are built as modern ES modules.
 */
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  // relative asset URLs so the built site works from any folder or host path
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@monaco-esm': fileURLToPath(new URL('./node_modules/monaco-editor/esm/vs', import.meta.url)),
    },
  },
  worker: { format: 'es' },
});
