/*
 * WHAT THIS FILE DOES
 *   The starting point of the web app. The browser runs this file first.
 *
 * HOW IT WORKS
 *   1. Loads the global styles (index.css) and sets up the code editor (lib/monaco).
 *   2. Finds the empty <div id="root"> in index.html and draws the <App /> component
 *      inside it with React. Everything you see on the page grows from <App />.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './lib/monaco';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
