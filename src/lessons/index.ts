/*
 * WHAT THIS FILE DOES
 *   The list of DSA topics and lessons (Arrays, Searching, Sorting, Strings,
 *   Recursion, Stacks & Queues, Graphs, DP), each with its C++ starter code.
 *
 * HOW IT WORKS
 *   - Each Lesson has a title, a summary, key ideas, code, example input and an
 *     optional `check` that verifies the result after a run.
 *   - "Challenge" lessons contain a deliberate bug for the student to find.
 *   - lessonCode() returns the lesson in the chosen language, using variants.ts for
 *     Python, Java and C, or a blank starter if that language has no version yet.
 *   - Nothing here is a recorded animation: every lesson is real code that the
 *     engine runs.
 */
import type { LessonCheck } from './checks';
import type { Lang } from '../languages/cpp/ast';
import { BLANK, VARIANTS } from './variants';

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  concept: string[];
  code: string;
  input?: string;
  challenge?: boolean;
  check?: LessonCheck;
}

/** the lesson's starter code in a given language (falls back to a blank template) */
export function lessonCode(l: Lesson, lang: Lang): { code: string; input?: string; ported: boolean } {
  if (lang === 'cpp') return { code: l.code, input: l.input, ported: true };
  const v = VARIANTS[l.id]?.[lang];
  if (v) return { code: v.code, input: v.input, ported: true };
  return { code: BLANK[lang], ported: false };
}

export function hasVariant(l: Lesson, lang: Lang): boolean {
  return lang === 'cpp' || !!VARIANTS[l.id]?.[lang];
}

export interface Topic {
  id: string;
  title: string;
  icon: string;
  status: 'ready' | 'beta' | 'planned';
  blurb: string;
  lessons: Lesson[];
}

const H = '#include <iostream>\nusing namespace std;\n\n';
const HV = '#include <iostream>\n#include <vector>\nusing namespace std;\n\n';

export const TOPICS: Topic[] = [
  {
    id: 'arrays',
    title: 'Arrays',
    icon: '▦',
    status: 'ready',
    blurb: 'Traversal, insertion, deletion and in-place updates.',
    lessons: [
      {
        id: 'arr-traverse',
        title: 'Traversal: sum & maximum',
        summary: 'Visit every element once, keeping a running sum and the largest value so far.',
        concept: ['A loop index i walks from 0 to n - 1.', 'Each step reads arr[i] once.', 'Watch sum and maxVal change in the Variables tab.'],
        code: `${H}int main() {
    int arr[] = {4, 9, 2, 7, 5};
    int n = 5;
    int sum = 0;
    int maxVal = arr[0];

    for (int i = 0; i < n; i++) {
        sum += arr[i];
        if (arr[i] > maxVal) {
            maxVal = arr[i];
        }
    }

    cout << "Sum: " << sum << endl;
    cout << "Max: " << maxVal << endl;
    return 0;
}
`,
        check: { type: 'output', expected: 'Sum: 27\nMax: 9' },
      },
      {
        id: 'arr-insert',
        title: 'Insertion at an index',
        summary: 'Shift elements right to open a gap, then place the new value.',
        concept: ['Shifting must go from the END backwards, otherwise values get overwritten.', 'The array needs spare capacity for the new element.'],
        code: `${H}int main() {
    int arr[8] = {10, 20, 30, 40, 50};
    int n = 5;          // current number of elements
    int pos = 2;        // insert here
    int value = 99;

    // shift elements one step to the right, starting from the end
    for (int i = n; i > pos; i--) {
        arr[i] = arr[i - 1];
    }
    arr[pos] = value;
    n++;

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '10 20 99 30 40 50' },
      },
      {
        id: 'arr-delete',
        title: 'Deletion at an index',
        summary: 'Remove an element by shifting everything after it one step left.',
        concept: ['After deleting, the logical size n shrinks by one.', 'The last slot keeps a stale copy — it is simply ignored.'],
        code: `${H}int main() {
    int arr[] = {3, 8, 6, 1, 9, 4};
    int n = 6;
    int pos = 1;   // delete arr[1]

    for (int i = pos; i < n - 1; i++) {
        arr[i] = arr[i + 1];
    }
    n--;

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '3 6 1 9 4' },
      },
      {
        id: 'arr-reverse',
        title: 'Reverse in place (two pointers)',
        summary: 'Swap the outermost pair and move both pointers inward.',
        concept: ['left starts at 0, right at n - 1.', 'Stop when they meet in the middle.'],
        code: `${H}int main() {
    int arr[] = {1, 2, 3, 4, 5, 6};
    int n = 6;
    int left = 0, right = n - 1;

    while (left < right) {
        swap(arr[left], arr[right]);
        left++;
        right--;
    }

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '6 5 4 3 2 1' },
      },
      {
        id: 'arr-challenge-sum',
        title: 'Debug: the sum is wrong',
        summary: 'This program should print the sum of the array, but it crashes. Find and fix the bug.',
        challenge: true,
        concept: ['Run it, read the error explanation, then fix the loop.'],
        code: `${H}int main() {
    int arr[] = {3, 1, 4, 1, 5};
    int n = 5;
    int total = 0;

    for (int i = 0; i <= n; i++) {
        total = total + arr[i];
    }

    cout << total << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '14' },
      },
    ],
  },
  {
    id: 'searching',
    title: 'Searching',
    icon: '⌕',
    status: 'ready',
    blurb: 'Linear search and binary search.',
    lessons: [
      {
        id: 'linear-search',
        title: 'Linear Search',
        summary: 'Check each element in order until the target is found.',
        concept: ['Worst case: n comparisons (O(n)).', 'Works on any array — sorted or not.', 'Run it and type a different target in the console when asked.'],
        code: `${H}int main() {
    int arr[] = {7, 2, 9, 4, 6, 1};
    int n = 6;
    int target;
    cin >> target;

    int index = -1;
    for (int i = 0; i < n; i++) {
        if (arr[i] == target) {
            index = i;
            break;
        }
    }

    cout << index << endl;
    return 0;
}
`,
        input: '6',
        check: { type: 'search', array: 'arr', target: 'target', algo: 'linear' },
      },
      {
        id: 'binary-search',
        title: 'Binary Search',
        summary: 'Halve the search range each step by comparing with the middle element.',
        concept: ['Requires a SORTED array.', 'low and high bound the range that can still contain the target.', 'Each step discards half: O(log n).'],
        code: `${H}int main() {
    int arr[] = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
    int n = 10;
    int target;
    cin >> target;

    int low = 0, high = n - 1;
    int result = -1;

    while (low <= high) {
        int mid = low + (high - low) / 2;
        if (arr[mid] == target) {
            result = mid;
            break;
        } else if (arr[mid] < target) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    cout << result << endl;
    return 0;
}
`,
        input: '23',
        check: { type: 'search', array: 'arr', target: 'target', algo: 'binary' },
      },
      {
        id: 'binary-search-challenge',
        title: 'Debug: binary search never ends',
        summary: 'Searching for 91 should print 6, but the program hangs. Why?',
        challenge: true,
        concept: ['Watch low, mid and high on the array.', 'The error panel shows which values stop changing.'],
        code: `${H}int main() {
    int arr[] = {3, 9, 14, 27, 33, 48, 91};
    int n = 7;
    int target = 91;

    int low = 0, high = n - 1, result = -1;
    while (low <= high) {
        int mid = (low + high) / 2;
        if (arr[mid] == target) {
            result = mid;
            break;
        } else if (arr[mid] < target) {
            low = mid;
        } else {
            high = mid - 1;
        }
    }
    cout << result << endl;
    return 0;
}
`,
        check: { type: 'search', array: 'arr', target: 'target', algo: 'binary' },
      },
      {
        id: 'binary-search-challenge2',
        title: 'Debug: binary search says "not found"',
        summary: 'Searching for 4 should print its index, but the program prints -1.',
        challenge: true,
        concept: ['Step through and compare which half is discarded with where 4 really is.'],
        code: `${H}int main() {
    int arr[] = {1, 4, 6, 10, 15, 21};
    int n = 6;
    int target = 4;

    int low = 0, high = n - 1, result = -1;
    while (low <= high) {
        int mid = (low + high) / 2;
        if (arr[mid] == target) {
            result = mid;
            break;
        } else if (arr[mid] > target) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }
    cout << result << endl;
    return 0;
}
`,
        check: { type: 'search', array: 'arr', target: 'target', algo: 'binary' },
      },
    ],
  },
  {
    id: 'sorting',
    title: 'Sorting',
    icon: '⇅',
    status: 'ready',
    blurb: 'Bubble, selection, insertion, merge and quick sort.',
    lessons: [
      {
        id: 'bubble-sort',
        title: 'Bubble Sort',
        summary: 'Repeatedly compare neighbours and swap them if they are in the wrong order.',
        concept: ['After pass i, the largest i + 1 elements are in their final place (green).', 'Inner loop bound n - i - 1 skips the already-sorted tail.', 'O(n²) comparisons.'],
        code: `${H}int main() {
    int arr[] = {5, 3, 8, 1, 2};
    int n = 5;

    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                swap(arr[j], arr[j + 1]);
            }
        }
    }

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'selection-sort',
        title: 'Selection Sort',
        summary: 'Find the minimum of the unsorted part and move it to the front.',
        concept: ['minIdx remembers where the smallest value is.', 'Only one swap per pass.', 'Asks for n and the values in the console while it runs.'],
        code: `${H}int main() {
    int n;
    cin >> n;
    int arr[n];
    for (int i = 0; i < n; i++) cin >> arr[i];

    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++) {
            if (arr[j] < arr[minIdx]) {
                minIdx = j;
            }
        }
        swap(arr[i], arr[minIdx]);
    }

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    cout << endl;
    return 0;
}
`,
        input: '6\n29 10 14 37 13 5',
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'insertion-sort',
        title: 'Insertion Sort',
        summary: 'Take the next element (key) and shift larger elements right until key fits.',
        concept: ['The left part arr[0..i-1] is always sorted.', 'Elements shift one position right — watch the writes.', 'Fast on almost-sorted input.'],
        code: `${HV}int main() {
    vector<int> arr = {12, 11, 13, 5, 6};
    int n = arr.size();

    for (int i = 1; i < n; i++) {
        int key = arr[i];
        int j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }

    for (int x : arr) cout << x << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'merge-sort',
        title: 'Merge Sort',
        summary: 'Split the array in halves recursively, then merge the sorted halves.',
        concept: ['Divide and conquer: O(n log n).', 'The recursion tree shows every mergeSort call.', 'L and R are temporary copies of each half.'],
        code: `${HV}void merge(vector<int>& arr, int left, int mid, int right) {
    vector<int> L, R;
    for (int i = left; i <= mid; i++) L.push_back(arr[i]);
    for (int i = mid + 1; i <= right; i++) R.push_back(arr[i]);

    int i = 0, j = 0, k = left;
    while (i < L.size() && j < R.size()) {
        if (L[i] <= R[j]) {
            arr[k] = L[i];
            i++;
        } else {
            arr[k] = R[j];
            j++;
        }
        k++;
    }
    while (i < L.size()) { arr[k] = L[i]; i++; k++; }
    while (j < R.size()) { arr[k] = R[j]; j++; k++; }
}

void mergeSort(vector<int>& arr, int left, int right) {
    if (left >= right) return;
    int mid = left + (right - left) / 2;
    mergeSort(arr, left, mid);
    mergeSort(arr, mid + 1, right);
    merge(arr, left, mid, right);
}

int main() {
    vector<int> arr = {38, 27, 43, 3, 9, 82, 10};
    mergeSort(arr, 0, arr.size() - 1);
    for (int x : arr) cout << x << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'quick-sort',
        title: 'Quick Sort',
        summary: 'Pick a pivot, partition smaller values to its left, then sort both sides.',
        concept: ['Lomuto partition: pivot = last element.', 'i marks the end of the "smaller than pivot" region.', 'Average O(n log n), worst O(n²).'],
        code: `${H}int partition(int arr[], int low, int high) {
    int pivot = arr[high];
    int i = low - 1;
    for (int j = low; j < high; j++) {
        if (arr[j] < pivot) {
            i++;
            swap(arr[i], arr[j]);
        }
    }
    swap(arr[i + 1], arr[high]);
    return i + 1;
}

void quickSort(int arr[], int low, int high) {
    if (low < high) {
        int p = partition(arr, low, high);
        quickSort(arr, low, p - 1);
        quickSort(arr, p + 1, high);
    }
}

int main() {
    int arr[] = {10, 80, 30, 90, 40, 50, 70};
    int n = 7;
    quickSort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    cout << endl;
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'bubble-challenge-oob',
        title: 'Debug: bubble sort crashes',
        summary: 'This bubble sort reads outside the array. Find out where and why.',
        challenge: true,
        concept: ['Watch j and j + 1 at the end of each pass.'],
        code: `${H}int main() {
    int arr[] = {4, 1, 3, 9, 7};
    int n = 5;

    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i; j++) {
            if (arr[j] > arr[j + 1]) {
                swap(arr[j], arr[j + 1]);
            }
        }
    }

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'bubble-challenge-order',
        title: 'Debug: sorted the wrong way',
        summary: 'Should sort in ascending order. Run it and compare the result with the expected state.',
        challenge: true,
        concept: ['Look at the comparison that decides when to swap.'],
        code: `${H}int main() {
    int arr[] = {6, 2, 9, 4, 1};
    int n = 5;

    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] < arr[j + 1]) {
                int temp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = temp;
            }
        }
    }

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
      {
        id: 'swap-challenge',
        title: 'Debug: values disappear',
        summary: 'After "sorting", some numbers are duplicated and others are gone.',
        challenge: true,
        concept: ['Look closely at how two elements are exchanged.'],
        code: `${H}int main() {
    int arr[] = {5, 1, 4, 2};
    int n = 4;

    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                arr[j] = arr[j + 1];
                arr[j + 1] = arr[j];
            }
        }
    }

    for (int i = 0; i < n; i++) cout << arr[i] << " ";
    return 0;
}
`,
        check: { type: 'sorted', array: 'arr' },
      },
    ],
  },
  {
    id: 'strings',
    title: 'Strings',
    icon: '“”',
    status: 'beta',
    blurb: 'Reversal, palindromes and frequency counting.',
    lessons: [
      {
        id: 'str-reverse',
        title: 'Reverse a string',
        summary: 'Two pointers swap characters from both ends.',
        concept: ['A string is an array of characters.'],
        code: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {
    string s;
    cin >> s;
    int i = 0, j = s.size() - 1;
    while (i < j) {
        swap(s[i], s[j]);
        i++;
        j--;
    }
    cout << s << endl;
    return 0;
}
`,
        input: 'stack',
        check: { type: 'output', expected: 'kcats' },
      },
      {
        id: 'str-palindrome',
        title: 'Palindrome check',
        summary: 'Compare characters from the outside in.',
        concept: ['Stop early as soon as a mismatch is found.'],
        code: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {
    string s = "racecar";
    int left = 0, right = s.length() - 1;
    bool isPal = true;
    while (left < right) {
        if (s[left] != s[right]) {
            isPal = false;
            break;
        }
        left++;
        right--;
    }
    cout << (isPal ? "Palindrome" : "Not a palindrome") << endl;
    return 0;
}
`,
      },
      {
        id: 'str-freq',
        title: 'Character frequency',
        summary: 'Count each letter with an array of 26 counters.',
        concept: ["s[i] - 'a' maps 'a'..'z' to 0..25."],
        code: `#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {
    string s = "banana";
    int freq[26] = {0};
    for (int i = 0; i < s.size(); i++) {
        freq[s[i] - 'a']++;
    }
    for (int c = 0; c < 26; c++) {
        if (freq[c] > 0) {
            cout << (char)('a' + c) << ": " << freq[c] << endl;
        }
    }
    return 0;
}
`,
      },
    ],
  },
  {
    id: 'recursion',
    title: 'Recursion',
    icon: '↻',
    status: 'beta',
    blurb: 'Factorial, Fibonacci and the recursion tree.',
    lessons: [
      {
        id: 'factorial',
        title: 'Factorial',
        summary: 'n! = n × (n-1)!, with 1! = 1 as the base case.',
        concept: ['Each call waits on the call stack until the smaller call returns.'],
        code: `${H}long long factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

int main() {
    cout << factorial(5) << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '120' },
      },
      {
        id: 'fibonacci-rec',
        title: 'Fibonacci (recursion tree)',
        summary: 'fib(n) = fib(n-1) + fib(n-2) — see how many repeated calls happen.',
        concept: ['The tree shows the same subproblem computed many times → motivates DP.'],
        code: `${H}int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

int main() {
    cout << fib(5) << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '5' },
      },
      {
        id: 'recursion-challenge',
        title: 'Debug: the recursion never stops',
        summary: 'sumTo(n) should return 1 + 2 + … + n.',
        challenge: true,
        concept: ['Check the base case and the argument of the recursive call.'],
        code: `${H}int sumTo(int n) {
    if (n == 0) return 0;
    return n + sumTo(n - 2);
}

int main() {
    cout << sumTo(5) << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '15' },
      },
    ],
  },
  {
    id: 'stacks-queues',
    title: 'Stacks & Queues',
    icon: '☰',
    status: 'beta',
    blurb: 'Push, pop, enqueue and dequeue.',
    lessons: [
      {
        id: 'stack-basic',
        title: 'Stack: balanced brackets',
        summary: 'Push opening brackets, pop when a closing bracket matches.',
        concept: ['LIFO: last in, first out.'],
        code: `#include <iostream>\n#include <stack>\n#include <string>\nusing namespace std;\n\nint main() {
    string s = "{[()]}";
    stack<char> st;
    bool ok = true;
    for (int i = 0; i < s.size(); i++) {
        char c = s[i];
        if (c == '(' || c == '[' || c == '{') {
            st.push(c);
        } else {
            if (st.empty()) { ok = false; break; }
            char top = st.top();
            st.pop();
            if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {
                ok = false;
                break;
            }
        }
    }
    if (!st.empty()) ok = false;
    cout << (ok ? "Balanced" : "Not balanced") << endl;
    return 0;
}
`,
      },
      {
        id: 'queue-basic',
        title: 'Queue: enqueue & dequeue',
        summary: 'Elements leave in the same order they arrived.',
        concept: ['FIFO: first in, first out.'],
        code: `#include <iostream>\n#include <queue>\nusing namespace std;\n\nint main() {
    queue<int> q;
    for (int i = 1; i <= 4; i++) {
        q.push(i * 10);       // enqueue
    }
    while (!q.empty()) {
        cout << q.front() << " ";
        q.pop();              // dequeue
    }
    cout << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '10 20 30 40' },
      },
    ],
  },
  {
    id: 'graphs',
    title: 'Graphs',
    icon: '◈',
    status: 'beta',
    blurb: 'BFS, DFS and shortest paths on an adjacency matrix.',
    lessons: [
      {
        id: 'bfs',
        title: 'BFS & shortest path',
        summary: 'Explore level by level with a queue; dist[] holds the fewest edges from the start.',
        concept: ['adj[u][v] = 1 means an edge between u and v.', 'Each node is visited once.'],
        code: `#include <iostream>\n#include <vector>\n#include <queue>\nusing namespace std;\n\nint main() {
    int n = 6;
    vector<vector<int>> adj = {
        {0, 1, 1, 0, 0, 0},
        {1, 0, 0, 1, 0, 0},
        {1, 0, 0, 1, 1, 0},
        {0, 1, 1, 0, 0, 1},
        {0, 0, 1, 0, 0, 1},
        {0, 0, 0, 1, 1, 0}
    };
    vector<int> dist(n, -1);
    queue<int> q;
    dist[0] = 0;
    q.push(0);
    while (!q.empty()) {
        int u = q.front();
        q.pop();
        for (int v = 0; v < n; v++) {
            if (adj[u][v] == 1 && dist[v] == -1) {
                dist[v] = dist[u] + 1;
                q.push(v);
            }
        }
    }
    for (int i = 0; i < n; i++) cout << i << ": " << dist[i] << endl;
    return 0;
}
`,
      },
      {
        id: 'dfs',
        title: 'DFS (recursive)',
        summary: 'Go as deep as possible before backtracking.',
        concept: ['The call stack is the DFS stack.'],
        code: `#include <iostream>\n#include <vector>\nusing namespace std;\n\nvector<vector<int>> adj = {
    {0, 1, 1, 0, 0},
    {1, 0, 0, 1, 0},
    {1, 0, 0, 0, 1},
    {0, 1, 0, 0, 0},
    {0, 0, 1, 0, 0}
};
vector<bool> visited(5, false);

void dfs(int u) {
    visited[u] = true;
    cout << u << " ";
    for (int v = 0; v < 5; v++) {
        if (adj[u][v] == 1 && !visited[v]) {
            dfs(v);
        }
    }
}

int main() {
    dfs(0);
    cout << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '0 1 3 2 4' },
      },
    ],
  },
  {
    id: 'dp',
    title: 'Dynamic Programming',
    icon: '▤',
    status: 'beta',
    blurb: 'Fibonacci tabulation and 0/1 knapsack.',
    lessons: [
      {
        id: 'dp-fib',
        title: 'Fibonacci (tabulation)',
        summary: 'Fill dp[i] = dp[i-1] + dp[i-2] from the bottom up — each value computed once.',
        concept: ['Compare with the recursive version: no repeated work.'],
        code: `${HV}int main() {
    int n = 10;
    vector<long long> dp(n + 1, 0);
    dp[0] = 0;
    dp[1] = 1;
    for (int i = 2; i <= n; i++) {
        dp[i] = dp[i - 1] + dp[i - 2];
    }
    cout << dp[n] << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '55' },
      },
      {
        id: 'knapsack',
        title: '0/1 Knapsack',
        summary: 'dp[i][w] = best value using the first i items with capacity w.',
        concept: ['Either skip item i, or take it if it fits.', 'The table fills row by row.'],
        code: `${HV}int main() {
    int n = 3, W = 5;
    int wt[] = {1, 3, 4};
    int val[] = {15, 20, 30};
    vector<vector<int>> dp(n + 1, vector<int>(W + 1, 0));

    for (int i = 1; i <= n; i++) {
        for (int w = 0; w <= W; w++) {
            dp[i][w] = dp[i - 1][w];
            if (wt[i - 1] <= w) {
                dp[i][w] = max(dp[i][w], val[i - 1] + dp[i - 1][w - wt[i - 1]]);
            }
        }
    }
    cout << dp[n][W] << endl;
    return 0;
}
`,
        check: { type: 'output', expected: '45' },
      },
    ],
  },
  {
    id: 'linked-lists',
    title: 'Linked Lists',
    icon: '⛓',
    status: 'planned',
    blurb: 'Needs struct + pointer support in the engine — planned next.',
    lessons: [],
  },
  {
    id: 'trees',
    title: 'Trees',
    icon: '⵿',
    status: 'planned',
    blurb: 'Binary trees, BST and traversals — planned (needs struct + pointers).',
    lessons: [],
  },
];

export const PLAYGROUND_CODE = `#include <iostream>
using namespace std;

int main() {
    int n;
    cout << "How many numbers? ";
    cin >> n;
    int arr[n];
    cout << "Enter them: ";
    for (int i = 0; i < n; i++) cin >> arr[i];

    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            if (arr[i] > arr[j]) {
                swap(arr[i], arr[j]);
            }
        }
    }

    cout << "Sorted:";
    for (int i = 0; i < n; i++) cout << " " << arr[i];
    cout << endl;
    return 0;
}
`;

export function findLesson(id: string): { topic: Topic; lesson: Lesson } | undefined {
  for (const topic of TOPICS) {
    const lesson = topic.lessons.find((l) => l.id === id);
    if (lesson) return { topic, lesson };
  }
}
