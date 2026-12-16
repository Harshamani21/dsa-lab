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
        code: `// What it does: adds up all the numbers in the array and finds the largest one.
// How it works: one loop visits every element once. "sum" keeps a running total
// and "maxVal" remembers the biggest value seen so far.

${H}int main() {
    // The array we will scan
    int arr[] = {4, 9, 2, 7, 5};
    int n = 5;
    int sum = 0;
    // Start by assuming the first element is the largest
    int maxVal = arr[0];

    // Visit every index from 0 to n - 1
    for (int i = 0; i < n; i++) {
        // Add the current element to the running total
        sum += arr[i];
        // Found a bigger value? Remember it as the new maximum
        if (arr[i] > maxVal) {
            maxVal = arr[i];
        }
    }

    // Show the results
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
        code: `// What it does: inserts the value 99 at position 2 of the array.
// How it works: an array cannot "open a gap" by itself, so every element from
// the end down to position 2 is shifted one place to the right first, then 99
// is written into the free slot and the element count n grows by one.

${H}int main() {
    int arr[8] = {10, 20, 30, 40, 50};
    // How many slots are currently in use (the array has room for 8)
    int n = 5;
    int pos = 2;        // insert here
    int value = 99;

    // Walk backwards from the end so no value is overwritten before it is moved
    for (int i = n; i > pos; i--) {
        // Shift one element to the right
        arr[i] = arr[i - 1];
    }
    // The gap is now at pos: put the new value there
    arr[pos] = value;
    // One more element is in use
    n++;

    // Print the array after the insertion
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
        code: `// What it does: deletes the element at position 1 from the array.
// How it works: every element after position 1 is shifted one place to the left,
// which overwrites the deleted value, then the element count n shrinks by one.

${H}int main() {
    int arr[] = {3, 8, 6, 1, 9, 4};
    int n = 6;
    // Index of the element to remove
    int pos = 1;

    // Start at the deleted position and stop before the last element
    for (int i = pos; i < n - 1; i++) {
        // Pull the next element one place to the left
        arr[i] = arr[i + 1];
    }
    // The array now has one element less
    n--;

    // Print what is left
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
        code: `// What it does: reverses the array in place (1 2 3 4 5 6 becomes 6 5 4 3 2 1).
// How it works: two pointers start at both ends. Their elements are swapped,
// then the pointers move toward each other until they meet in the middle.

${H}int main() {
    int arr[] = {1, 2, 3, 4, 5, 6};
    int n = 6;
    // left starts at the first element, right at the last
    int left = 0, right = n - 1;

    // Keep going until the pointers meet
    while (left < right) {
        // Exchange the two outer elements
        swap(arr[left], arr[right]);
        // Move both pointers one step toward the middle
        left++;
        right--;
    }

    // Print the reversed array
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
        code: `// Debug challenge: this program should add up all the elements and print 14,
// but it crashes. Run it, read the explanation, then fix the bug yourself.

${H}int main() {
    int arr[] = {3, 1, 4, 1, 5};
    int n = 5;
    // The running total starts at zero
    int total = 0;

    // Visit the elements one by one
    for (int i = 0; i <= n; i++) {
        // Add the current element to the total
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
        code: `// What it does: asks for a number and prints the index where it appears in the
// array, or -1 if it is not there.
// How it works: check the elements one by one from the start. Stop as soon as
// one equals the target. This works on any array, sorted or not: O(n).

${H}int main() {
    int arr[] = {7, 2, 9, 4, 6, 1};
    int n = 6;
    int target;
    // Read the number to look for (the console asks you)
    cin >> target;

    // -1 means "not found yet"
    int index = -1;
    // Check every position in order
    for (int i = 0; i < n; i++) {
        // Is this the number we want?
        if (arr[i] == target) {
            // Remember where it was found
            index = i;
            // Found it: no need to look further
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
        code: `// What it does: asks for a number and finds its index in a SORTED array, or -1.
// How it works: low and high mark the part of the array that can still contain
// the target. Each step looks at the middle element and throws away the half
// that cannot contain the target, so it needs only about log2(n) steps.

${H}int main() {
    int arr[] = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
    int n = 10;
    int target;
    // Read the number to look for (the console asks you)
    cin >> target;

    // At first the whole array is the search range
    int low = 0, high = n - 1;
    int result = -1;

    // Repeat while the range is not empty
    while (low <= high) {
        // Middle of the range (written this way to avoid overflow)
        int mid = low + (high - low) / 2;
        // Found the target in the middle
        if (arr[mid] == target) {
            result = mid;
            break;
        } else if (arr[mid] < target) {  // Middle is too small: the target can only be on the right
            // Discard the left half, including mid
            low = mid + 1;
        } else {  // Middle is too big: the target can only be on the left
            // Discard the right half, including mid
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
        code: `// Debug challenge: searching for 91 should print 6, but the program never ends.
// Watch low, mid and high in the visualization to find out why.

${H}int main() {
    int arr[] = {3, 9, 14, 27, 33, 48, 91};
    int n = 7;
    int target = 91;

    // The search range starts as the whole array
    int low = 0, high = n - 1, result = -1;
    // Repeat while the range is not empty
    while (low <= high) {
        // Look at the middle element
        int mid = (low + high) / 2;
        if (arr[mid] == target) {
            result = mid;
            break;
        } else if (arr[mid] < target) {  // Middle is too small: move the range to the right
            low = mid;
        } else {  // Middle is too big: move the range to the left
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
        code: `// Debug challenge: 4 is in the array, but the program prints -1 (not found).
// Step through it and compare which half is thrown away with where 4 really is.

${H}int main() {
    int arr[] = {1, 4, 6, 10, 15, 21};
    int n = 6;
    int target = 4;

    // The search range starts as the whole array
    int low = 0, high = n - 1, result = -1;
    // Repeat while the range is not empty
    while (low <= high) {
        // Look at the middle element
        int mid = (low + high) / 2;
        if (arr[mid] == target) {
            result = mid;
            break;
        } else if (arr[mid] > target) {  // Decide which half to keep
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
        code: `// What it does: sorts the array from smallest to largest with bubble sort.
// How it works: compare each pair of neighbours and swap them if they are in the
// wrong order. After each pass the largest remaining value has "bubbled" to the
// end, so every pass can stop one element earlier. O(n^2) comparisons.

${H}int main() {
    int arr[] = {5, 3, 8, 1, 2};
    int n = 5;

    // One pass per element; after pass i the last i elements are already in place
    for (int i = 0; i < n - 1; i++) {
        // Compare neighbours up to the part that is not sorted yet
        for (int j = 0; j < n - i - 1; j++) {
            // Left neighbour bigger than right one: wrong order
            if (arr[j] > arr[j + 1]) {
                // Swap them so the bigger value moves right
                swap(arr[j], arr[j + 1]);
            }
        }
    }

    // Print the sorted array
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
        code: `// What it does: reads n numbers from the console and sorts them with selection sort.
// How it works: for each position i, find the smallest value in the unsorted part
// (from i to the end) and swap it into position i. Only one swap per pass.

${H}int main() {
    int n;
    // Ask how many numbers will be entered
    cin >> n;
    int arr[n];
    // Read the numbers into the array
    for (int i = 0; i < n; i++) cin >> arr[i];

    // Fill positions 0, 1, 2 ... with the right value
    for (int i = 0; i < n - 1; i++) {
        // Assume the smallest value of the unsorted part is at i
        int minIdx = i;
        // Look through the rest of the unsorted part
        for (int j = i + 1; j < n; j++) {
            // Smaller value found?
            if (arr[j] < arr[minIdx]) {
                // Remember where the new smallest value is
                minIdx = j;
            }
        }
        // Move the smallest value into position i
        swap(arr[i], arr[minIdx]);
    }

    // Print the sorted array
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
        code: `// What it does: sorts the array with insertion sort.
// How it works: the left part of the array is kept sorted. Each new element (the
// "key") is taken out, bigger elements are shifted one place right to make room,
// and the key is dropped into the gap, like sorting playing cards in your hand.

${HV}int main() {
    vector<int> arr = {12, 11, 13, 5, 6};
    int n = arr.size();

    // arr[0] alone is already "sorted"; insert the others one by one
    for (int i = 1; i < n; i++) {
        // Take out the element to insert
        int key = arr[i];
        // Start comparing with the element just before it
        int j = i - 1;
        // While the sorted part has bigger values...
        while (j >= 0 && arr[j] > key) {
            // ...shift them one place to the right
            arr[j + 1] = arr[j];
            j--;
        }
        // Drop the key into the gap
        arr[j + 1] = key;
    }

    // Print the sorted array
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
        code: `// What it does: sorts the array with merge sort.
// How it works (divide and conquer): split the array in half, sort each half
// with the same function (recursion), then merge the two sorted halves by
// repeatedly taking the smaller front element. O(n log n). Watch the recursion
// tree to see the splits.

${HV}// merge: combine the sorted parts arr[left..mid] and arr[mid+1..right]
void merge(vector<int>& arr, int left, int mid, int right) {
    vector<int> L, R;
    // Copy both halves into temporary arrays L and R
    for (int i = left; i <= mid; i++) L.push_back(arr[i]);
    for (int i = mid + 1; i <= right; i++) R.push_back(arr[i]);

    // i walks through L, j through R, k is where the next value goes in arr
    int i = 0, j = 0, k = left;
    while (i < L.size() && j < R.size()) {
        // Take the smaller of the two front elements
        if (L[i] <= R[j]) {
            arr[k] = L[i];
            i++;
        } else {
            arr[k] = R[j];
            j++;
        }
        k++;
    }
    // Copy whatever is left in L...
    while (i < L.size()) { arr[k] = L[i]; i++; k++; }
    // ...and whatever is left in R
    while (j < R.size()) { arr[k] = R[j]; j++; k++; }
}

// mergeSort: sort arr[left..right]
void mergeSort(vector<int>& arr, int left, int right) {
    // Base case: 0 or 1 element is already sorted
    if (left >= right) return;
    // Split point
    int mid = left + (right - left) / 2;
    // Sort the left half
    mergeSort(arr, left, mid);
    // Sort the right half
    mergeSort(arr, mid + 1, right);
    // Merge the two sorted halves
    merge(arr, left, mid, right);
}

int main() {
    vector<int> arr = {38, 27, 43, 3, 9, 82, 10};
    // Sort the whole array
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
        code: `// What it does: sorts the array with quick sort.
// How it works: pick a pivot (here the last element) and partition the array so
// everything smaller than the pivot is on its left and everything else on its
// right. The pivot is then in its final place; sort both sides recursively.
// O(n log n) on average.

${H}// partition: place the pivot in its final position and return that position
int partition(int arr[], int low, int high) {
    // Use the last element as the pivot
    int pivot = arr[high];
    // i marks the end of the "smaller than pivot" area
    int i = low - 1;
    // Look at every element except the pivot
    for (int j = low; j < high; j++) {
        // Smaller than the pivot?
        if (arr[j] < pivot) {
            // Grow the "smaller" area...
            i++;
            // ...and move this element into it
            swap(arr[i], arr[j]);
        }
    }
    // Put the pivot right after the smaller elements
    swap(arr[i + 1], arr[high]);
    return i + 1;
}

// quickSort: sort arr[low..high]
void quickSort(int arr[], int low, int high) {
    // Ranges with 0 or 1 element are already sorted
    if (low < high) {
        // p is the pivot position
        int p = partition(arr, low, high);
        // Sort the part left of the pivot
        quickSort(arr, low, p - 1);
        // Sort the part right of the pivot
        quickSort(arr, p + 1, high);
    }
}

int main() {
    int arr[] = {10, 80, 30, 90, 40, 50, 70};
    int n = 7;
    // Sort the whole array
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
        code: `// Debug challenge: this bubble sort crashes before it finishes.
// Run it, read the error explanation, and fix the bug yourself.

${H}int main() {
    int arr[] = {4, 1, 3, 9, 7};
    int n = 5;

    // One pass per element
    for (int i = 0; i < n - 1; i++) {
        // Compare neighbours in this pass
        for (int j = 0; j < n - i; j++) {
            // Wrong order? Swap them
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
        code: `// Debug challenge: this should sort the numbers from smallest to largest,
// but the result comes out in the wrong order. Find the bug.

${H}int main() {
    int arr[] = {6, 2, 9, 4, 1};
    int n = 5;

    // One pass per element
    for (int i = 0; i < n - 1; i++) {
        // Compare neighbours
        for (int j = 0; j < n - i - 1; j++) {
            // Decide whether the pair must be swapped
            if (arr[j] < arr[j + 1]) {
                // Swap the pair using a temporary variable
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
        code: `// Debug challenge: after "sorting", some numbers appear twice and others are gone.
// Look closely at how two elements are exchanged.

${H}int main() {
    int arr[] = {5, 1, 4, 2};
    int n = 4;

    // One pass per element
    for (int i = 0; i < n - 1; i++) {
        // Compare neighbours
        for (int j = 0; j < n - i - 1; j++) {
            // Wrong order: exchange the two values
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
        code: `// What it does: reads a word and prints it backwards.
// How it works: a string is an array of characters. Two indexes start at both
// ends, swap their characters and move toward the middle.

#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {
    string s;
    // Read a word (the console asks you)
    cin >> s;
    // i starts at the first character, j at the last
    int i = 0, j = s.size() - 1;
    // Until the two indexes meet
    while (i < j) {
        // Exchange the outer characters
        swap(s[i], s[j]);
        // Move both indexes toward the middle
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
        code: `// What it does: checks whether a word reads the same forwards and backwards.
// How it works: compare the first and last characters, then the second and
// second-to-last, and so on. One mismatch is enough to say "not a palindrome".

#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {
    string s = "racecar";
    int left = 0, right = s.length() - 1;
    // Assume it is a palindrome until a mismatch is found
    bool isPal = true;
    // Compare pairs from the outside in
    while (left < right) {
        // Characters differ: not a palindrome
        if (s[left] != s[right]) {
            isPal = false;
            break;
        }
        // Move to the next pair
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
        code: `// What it does: counts how many times each letter appears in "banana".
// How it works: freq has one counter per letter a..z. For each character,
// s[i] - 'a' turns the letter into an index (a = 0, b = 1 ...) and that counter
// goes up by one. Then every letter with a count above 0 is printed.

#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {
    string s = "banana";
    // One counter per letter, all starting at 0
    int freq[26] = {0};
    // Look at every character
    for (int i = 0; i < s.size(); i++) {
        // Count it: a goes to freq[0], b to freq[1] ...
        freq[s[i] - 'a']++;
    }
    // Go through the alphabet
    for (int c = 0; c < 26; c++) {
        // Print only letters that appeared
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
        code: `// What it does: computes 5! = 5 x 4 x 3 x 2 x 1 = 120 with recursion.
// How it works: n! = n x (n - 1)!. The function calls itself with a smaller n
// until it reaches the base case n <= 1. Watch the recursion tree and call stack.

${H}// factorial(n) returns n!
long long factorial(int n) {
    // Base case: 1! = 1 (stops the recursion)
    if (n <= 1) return 1;
    // Recursive case: n! = n x (n - 1)!
    return n * factorial(n - 1);
}

int main() {
    // Start the recursion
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
        code: `// What it does: computes the 5th Fibonacci number (0 1 1 2 3 5 ...) recursively.
// How it works: fib(n) = fib(n - 1) + fib(n - 2). Each call makes two more calls,
// so the recursion tree shows the same values being computed again and again.
// Compare with "Fibonacci (tabulation)" in Dynamic Programming.

${H}// fib(n) returns the n-th Fibonacci number
int fib(int n) {
    // Base cases: fib(0) = 0 and fib(1) = 1
    if (n <= 1) return n;
    // Add the two previous Fibonacci numbers
    return fib(n - 1) + fib(n - 2);
}

int main() {
    // Start the recursion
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
        code: `// Debug challenge: sumTo(5) should return 5 + 4 + 3 + 2 + 1 = 15, but the
// program never finishes. Watch the recursion tree to see what goes wrong.

${H}// sumTo(n) should return 1 + 2 + ... + n
int sumTo(int n) {
    // Base case
    if (n == 0) return 0;
    // Recursive case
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
        code: `// What it does: checks whether the brackets in "{[()]}" are balanced.
// How it works: opening brackets are pushed on a stack. Each closing bracket must
// match the bracket on top of the stack, which is then popped. At the end the
// stack must be empty. Last in, first out is exactly what nesting needs.

#include <iostream>\n#include <stack>\n#include <string>\nusing namespace std;\n\nint main() {
    string s = "{[()]}";
    // Holds the opening brackets that are still waiting for their partner
    stack<char> st;
    bool ok = true;
    // Read the brackets from left to right
    for (int i = 0; i < s.size(); i++) {
        char c = s[i];
        // An opening bracket...
        if (c == '(' || c == '[' || c == '{') {
            // ...goes on top of the stack
            st.push(c);
        } else {
            // A closing bracket with nothing to match: unbalanced
            if (st.empty()) { ok = false; break; }
            // Take the most recent opening bracket
            char top = st.top();
            st.pop();
            // It must be the same kind as the closing bracket
            if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {
                ok = false;
                break;
            }
        }
    }
    // Leftover opening brackets mean unbalanced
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
        code: `// What it does: puts 10, 20, 30, 40 in a queue and takes them out again.
// How it works: a queue is first in, first out. Values join at the back
// (enqueue) and leave from the front (dequeue), so they come out in the same
// order they went in.

#include <iostream>\n#include <queue>\nusing namespace std;\n\nint main() {
    // An empty queue
    queue<int> q;
    // Add the values at the back
    for (int i = 1; i <= 4; i++) {
        q.push(i * 10);       // enqueue
    }
    // Until the queue is empty...
    while (!q.empty()) {
        // ...take the value at the front and print it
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
        code: `// What it does: finds the distance (number of edges) from node 0 to every node.
// How it works (breadth-first search): start at node 0 with distance 0. Take
// nodes out of a queue one at a time; every neighbour not reached yet gets
// distance + 1 and joins the queue. Nodes are reached in order of distance.

#include <iostream>\n#include <vector>\n#include <queue>\nusing namespace std;\n\nint main() {
    int n = 6;
    // Adjacency matrix: adj[u][v] == 1 means there is an edge between u and v
    vector<vector<int>> adj = {
        {0, 1, 1, 0, 0, 0},
        {1, 0, 0, 1, 0, 0},
        {1, 0, 0, 1, 1, 0},
        {0, 1, 1, 0, 0, 1},
        {0, 0, 1, 0, 0, 1},
        {0, 0, 0, 1, 1, 0}
    };
    // -1 means "not reached yet"
    vector<int> dist(n, -1);
    queue<int> q;
    // The start node is at distance 0...
    dist[0] = 0;
    // ...and is the first node to explore
    q.push(0);
    // Explore nodes in the order they were reached
    while (!q.empty()) {
        // Take the next node from the front of the queue
        int u = q.front();
        q.pop();
        // Look at every possible neighbour
        for (int v = 0; v < n; v++) {
            // Connected and not reached yet?
            if (adj[u][v] == 1 && dist[v] == -1) {
                // It is one step further than u
                dist[v] = dist[u] + 1;
                // Explore it later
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
        code: `// What it does: visits every node reachable from node 0 and prints them in the
// order they are visited.
// How it works (depth-first search): visit a node, mark it, then go as deep as
// possible through its first unvisited neighbour before trying the next one.
// The call stack remembers the way back. Watch the recursion tree.

#include <iostream>\n#include <vector>\nusing namespace std;\n\n// Adjacency matrix: adj[u][v] == 1 means there is an edge between u and v
vector<vector<int>> adj = {
    {0, 1, 1, 0, 0},
    {1, 0, 0, 1, 0},
    {1, 0, 0, 0, 1},
    {0, 1, 0, 0, 0},
    {0, 0, 1, 0, 0}
};
// Remembers which nodes were already visited
vector<bool> visited(5, false);

// Visit node u and everything reachable from it
void dfs(int u) {
    // Mark u so it is never visited twice
    visited[u] = true;
    cout << u << " ";
    // Try every neighbour in order
    for (int v = 0; v < 5; v++) {
        // Connected and not visited yet?
        if (adj[u][v] == 1 && !visited[v]) {
            // Go deeper from that neighbour
            dfs(v);
        }
    }
}

int main() {
    // Start the search at node 0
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
        code: `// What it does: computes the 10th Fibonacci number (55) with dynamic programming.
// How it works (tabulation): dp[i] holds fib(i). Fill the table from the bottom
// up using dp[i] = dp[i - 1] + dp[i - 2], so every value is computed exactly
// once, unlike the recursive version.

${HV}int main() {
    int n = 10;
    // One table slot for each Fibonacci number 0..n
    vector<long long> dp(n + 1, 0);
    // The two starting values
    dp[0] = 0;
    dp[1] = 1;
    // Fill the rest of the table in order
    for (int i = 2; i <= n; i++) {
        // Each value is the sum of the two before it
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
        code: `// What it does: 0/1 knapsack. Picks items (each used at most once) with the
// highest total value that fits in a bag of capacity W = 5.
// How it works: dp[i][w] = best value using the first i items with capacity w.
// For each item there are two choices: skip it, or take it if it fits and add
// its value to the best result for the remaining capacity.

${HV}int main() {
    int n = 3, W = 5;
    // Weight of each item
    int wt[] = {1, 3, 4};
    // Value of each item
    int val[] = {15, 20, 30};
    // Table with (n + 1) rows and (W + 1) columns, all 0
    vector<vector<int>> dp(n + 1, vector<int>(W + 1, 0));

    // Consider the items one at a time
    for (int i = 1; i <= n; i++) {
        // For every possible capacity
        for (int w = 0; w <= W; w++) {
            // Option 1: skip item i
            dp[i][w] = dp[i - 1][w];
            // Option 2: take item i, if it fits
            if (wt[i - 1] <= w) {
                // Keep the better of the two options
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

export const PLAYGROUND_CODE = `// Playground: reads how many numbers you want, then the numbers, and sorts them.
// Press Run and type your input in the console when it asks. Change anything!

#include <iostream>
using namespace std;

int main() {
    int n;
    cout << "How many numbers? ";
    cin >> n;
    int arr[n];
    cout << "Enter them: ";
    // Read the numbers
    for (int i = 0; i < n; i++) cin >> arr[i];

    // For every position i...
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            // ...swap in any later value that is smaller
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
