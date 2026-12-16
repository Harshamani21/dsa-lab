# DSA Lab: an interactive DSA learning lab for C++, C, Java and Python

You write C++, C, Java or Python and watch it execute step by step. The visualization, variable panels and error explanations all come from **running your actual source code**. There are no pre-recorded animations.

```
npm install
npm run dev      # http://localhost:5173
npm test         # engine + lesson tests (37)
npm run build
```

## Layout

| Panel | What it shows |
|---|---|
| **Code editor** (Monaco) | Language picker (C++ · C · Java · Python), syntax highlighting, auto-indent, bracket pairs, Format, Run / Debug / Step / Reset, the current line plus the exact expression being evaluated, and error lines with squiggles |
| **Live visualization** | Arrays and vectors as cells or bars. It shows the compared cells (with an arc and `5 > 3 → true`), animated swaps, written and read cells, index pointers (`i`, `j`, `low`, `mid`, `high`, …), cells whose value is final, 2-D tables (DP and adjacency matrices), stacks and queues, and the recursion tree. Debug bar: restart, step back, play/pause, step, jump to end, timeline scrubber, speed |
| **Learning panel** | Lesson, Step (plain-English explanation, comparisons, active loops with iteration counts, changed variables, counters), Variables (all frames), Call stack, I/O, History (click any step to go back to it), Issues |

Shortcuts: `Ctrl/Cmd+Enter` run · `F10` / `→` step · `←` step back · `Space` play/pause.

## Languages

Pick the language in the header. All four go through the same tracing interpreter, so the visualization, step-through debugger and error explanations work identically:

- **C++ / C** share one C-family parser. C mode adds `printf`/`scanf` (with `&`), `puts`, `strlen`, char arrays, and explains C++-only code (`cout`, `vector`, `string`, references) in C terms.
- **Java** is parsed in its own mode: one class with `static` methods and fields, `int[]` arrays (`new int[n]`, `{…}`, `.length`), `String` (`charAt`, `length`, `substring`, `equals`…), `ArrayList`, `Stack`, `Queue`/`LinkedList`, `Scanner(System.in)`, `System.out.print/println/printf`, `Math.*`, `Arrays.sort/toString/fill`, `Integer.parseInt`. Java errors use Java names (`ArrayIndexOutOfBoundsException`, `StringIndexOutOfBoundsException`, `== on Strings` warning).
- **Python** has its own indentation-aware parser (`src/languages/python/parser.ts`) that lowers a teaching subset onto the shared AST: `def`, `if/elif/else`, `while`, `for … in range(…)` (traced as a counting loop) and `for x in list`, lists (indexing, negative indexes, slices, `append/pop/insert/remove/sort…`), comprehensions, tuple assignment (`a, b = b, a` is shown as a swap), f-strings, `print(sep=, end=)`, `input()`, `int/float/str/len/min/max/sum/sorted/range/map`. Errors read like Python's: `IndexError`, `TypeError`, `NameError`, `IndentationError`, `expected ':'`.

Core lessons (array basics, linear/binary search, bubble/selection/insertion/merge/quick sort, the out-of-bounds challenge, recursion, stacks/queues, DP) have hand-written versions in every language (`src/lessons/variants.ts`); the others fall back to C++ with a note.

## Interactive console input

There is no pre-filled input box. Press **Run**: when the program reaches `cin >>`, `scanf`, `sc.nextInt()` or `input()` and has no input yet, it **pauses** and the console shows `waiting for input → <variable>`. Type the value and press Enter; the program continues. The prompt text the program printed and your typed lines are shown interleaved, like a real terminal. **EOF** signals end of input.

Under the hood, execution is deterministic, so each submitted line re-runs the program in a fresh sandbox worker with all lines typed so far (`runCode(lang, code, stdin, { interactive: true })` returns `needsInput` when it runs out). The trace you step through is always one complete, real execution.

## How execution works (no fake animations)

```
source ─► lexer ─► parser (AST) ─► static analyzer ─► tracing interpreter ─► RunResult (trace) ─► UI
                        │                 │                     │
                  syntax errors     compile errors &      runtime errors
                  (friendly)        lint warnings         (OOB, ∞ loop, …)
```

- **`src/languages/cpp/`** is a tree-walking interpreter for a defined **subset of C++**. It records a `Step` for every meaningful action: a declaration, an assignment, a condition check, a loop check/update, a call or return, input/output. Each step holds a snapshot of every frame, every array, the events (compare / read / write / swap / call / return / container op), the active loops and running counters. Step Backward just shows the previous snapshot.
- **Sandbox:** each run happens in a **new Web Worker** (`src/engine/worker.ts`). It has no DOM and the interpreter never calls `eval`/`Function`. The main thread kills the worker after 10 s. Inside the interpreter there are hard limits: 4 M operations, 100 k iterations per loop, recursion depth 400, and 6000 recorded steps (execution continues past that without recording).
- **`src/engine/types.ts`** is a language-neutral trace format. The UI only reads this format.

### Error detection

| Kind | Examples |
|---|---|
| Syntax | missing `;` (points at the *end of the previous line*), unclosed `{`, `=>`, a for header with one `;`, a stray `else` |
| Compile | undeclared names (with "did you mean"), unknown functions, wrong argument count, `.size()` on a C array, `.push()` on a vector, `'a'` vs `"a"`, assigning to a `const` |
| Runtime | out-of-bounds (it explains *which* loop condition allows the bad index and what the last valid value is), division by zero, reading an uninitialized variable, `pop()` on an empty stack, missing input, integer overflow |
| Infinite loop / recursion | which variables stopped changing or are moving the wrong way; whether the update changes a different variable than the condition; whether the base case is unreachable |
| Lint (logic) | `if (x = 5)`, `for (...);`, `i++` in a `j` loop, a loop that counts the wrong way, a swap without a temp variable, a by-value `swap(int a, int b)`, a vector passed by value and then modified |
| Lesson checks | These inspect the finished trace. Examples: not sorted / sorted descending (flipped comparison) / values lost or duplicated / loops stop too early, a wrong search index (with the binary-search direction rule), wrong output |

Each issue explains **what the code is doing → what it should do → the expected state → a hint**. The lab never rewrites the student's code.

### Supported C++ subset

`int`, `long long`, `double`/`float`, `bool`, `char`, `string`, `auto`, `const`; C arrays (1-D/2-D, VLA, `{}` init); `vector<T>` (also nested), `stack<T>`, `queue<T>`; functions, recursion, references (`int&`, `vector<int>&`), array parameters; `if/else`, `for`, range-for, `while`, `do-while`, `switch`, `break`/`continue`; every arithmetic, logical, compound and ++/-- operator, the ternary, casts, `sizeof`; `cin`, `getline`, `cout` (`endl`, `fixed`, `setprecision`); `swap`, `min`, `max`, `abs`, `pow`, `sqrt`, `sort`/`reverse`/`fill` (with `begin()/end()` or `arr, arr+n`, `greater<int>()`), `memset`, `to_string`, `stoi`, `<cctype>` helpers, `INT_MAX`/`INT_MIN`, simple `#define`.

**Not supported yet** (the editor says so clearly): pointers, `struct`/`class`, `new`/`delete`, templates, `map`/`set`/`pair`, `printf`/`scanf`. Linked Lists and Trees are listed as *planned* modules because they need struct + pointer support.

## Project files: what each one does

Every code file also starts with a short "What this file does / How it works" note.

**How a run flows through the code:** you press Run → `App.tsx` sends the code to `engine/runner.ts` → a background worker (`engine/worker.ts`) calls `runCode()` in `languages/cpp/index.ts` → the code is parsed (`parser.ts` for C/C++/Java, `python/parser.ts` for Python), checked (`analyzer.ts`) and executed step by step (`interpreter.ts`) → the recorded steps come back → `Visualizer.tsx`, `LearnPanel.tsx` and `Console.tsx` draw them.

| File | What it does |
|---|---|
| `index.html` | The single web page; loads `src/main.tsx`. |
| `src/main.tsx` | Starts the React app. |
| `src/App.tsx` | The main screen: language picker, toolbar, the three panels, playback, console input flow, lesson checks. |
| `src/index.css` | Global styles, editor highlight colours, animations. |
| `src/components/CodeEditor.tsx` | The Monaco code editor, with current-line and error highlighting. |
| `src/components/Console.tsx` | Program output and the input line that appears when the program asks for input. |
| `src/components/Visualizer.tsx` | Draws arrays, grids, stacks/queues, pointers, compares/swaps and the recursion tree for the current step. |
| `src/components/LearnPanel.tsx` | Lesson, Step, Variables, Call stack, I/O, History and Issues tabs. |
| `src/engine/types.ts` | The trace format (RunResult, Step, events) shared by the engine and the screen. |
| `src/engine/runner.ts` | Runs code in a fresh sandboxed worker with a 10-second limit. |
| `src/engine/worker.ts` | The code inside the worker: runs the program and sends back the result. |
| `src/languages/cpp/index.ts` | `runCode()`: parse → check → run, for all four languages. |
| `src/languages/cpp/lexer.ts` | Splits C/C++/Java source into tokens. |
| `src/languages/cpp/ast.ts` | The shape of a parsed program, shared by all languages. |
| `src/languages/cpp/parser.ts` | Builds the program tree for C++, C and Java, with beginner-friendly syntax errors. |
| `src/languages/cpp/analyzer.ts` | Finds mistakes before running (undeclared names, wrong methods, risky patterns). |
| `src/languages/cpp/interpreter.ts` | Executes the program and records every step; language rules for C++, C, Java and Python. |
| `src/languages/python/parser.ts` | Reads Python (indentation, `range`, lists, f-strings…) into the shared program tree. |
| `src/lessons/index.ts` | Topics and lessons with C++ starter code and checks. |
| `src/lessons/variants.ts` | The same lessons in Python, Java and C, plus Playground starters. |
| `src/lessons/checks.ts` | After a run, checks the result (sorted? right index? right output?) and explains logic mistakes. |
| `src/lib/monaco.ts` | Sets up the editor: languages, theme, Format action. |
| `src/lib/editor.worker.ts` | Monaco's own background worker (editor features only). |
| `src/lib/format.ts` | Re-indents C/C++/Java code for the Format button. |
| `src/lib/storage.ts` | Saves snippets, drafts and settings in the browser. |
| `tests/*.test.ts` | Automated tests (`npm test`): engine, every lesson in every language, Python/Java/C and input. |
| `vite.config.ts` | Build settings for Vite. |
| `.github/workflows/deploy.yml` | Builds, tests and publishes the site to GitHub Pages on every push to `main`. |

## Modules

- **Ready:** Arrays (traversal, insertion, deletion, reverse), Searching (linear, binary), Sorting (bubble, selection, insertion, merge, quick).
- **Beta:** Strings, Recursion, Stacks & Queues, Graphs (BFS/DFS/shortest path on an adjacency matrix), DP (Fibonacci, knapsack).
- **Planned:** Linked Lists and Trees.
- 🐞 "Debug" lessons are broken programs for students to fix.
- Your code drafts save per lesson automatically, and named snippets are kept in `localStorage`.

## Extending

- **New lesson:** add it to `src/lessons/index.ts`, optionally with a `check` (`sorted`, `search`, `output`), or add a new check type in `src/lessons/checks.ts`.
- **New language:** implement `LanguageBackend.run(code, input): RunResult` (see `src/engine/types.ts`) and dispatch to it in `src/engine/worker.ts`.
- **Full C++ (pointers, STL, etc.):** the same `RunResult` contract could be produced by a server-side container that compiles instrumented code, or runs it under gdb with stepping (for example a Docker/gVisor/nsjail service with CPU, memory and network limits). The UI would not need to change.
