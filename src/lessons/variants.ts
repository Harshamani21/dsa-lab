/*
 * WHAT THIS FILE DOES
 *   The same lessons written in Python, Java and C, plus the Playground starter for
 *   each language and a blank template.
 *
 * HOW IT WORKS
 *   VARIANTS maps a lesson id to its code per language. Variable names (arr,
 *   target ...) and printed output match the C++ version, so the same lesson checks
 *   work in every language. Lessons missing here fall back to the C++ code.
 */
import type { Lang } from '../languages/cpp/ast';

export interface Variant {
  code: string;
  input?: string;
}

const J = (body: string, extra = '') => `import java.util.*;

public class Main {
${extra}    public static void main(String[] args) {
${body}    }
}
`;
const C = (body: string, extra = '') => `#include <stdio.h>

${extra}int main() {
${body}    return 0;
}
`;

export const VARIANTS: Record<string, Partial<Record<Lang, Variant>>> = {
  'arr-traverse': {
    python: {
      code: `# What it does: adds up all the numbers in the array and finds the largest one.
# How it works: one loop visits every element once. "sum" keeps a running total
# and "maxVal" remembers the biggest value seen so far.

# The array we will scan
arr = [4, 9, 2, 7, 5]
n = len(arr)
total = 0
# Start by assuming the first element is the largest
maxVal = arr[0]

# Visit every index from 0 to n - 1
for i in range(n):
    # Add the current element to the running total
    total += arr[i]
    # Found a bigger value? Remember it as the new maximum
    if arr[i] > maxVal:
        maxVal = arr[i]

# Show the results
print("Sum:", total)
print("Max:", maxVal)
`,
    },
    java: {
      code: J(`        // What it does: adds up all the numbers in the array and finds the largest one.
        // How it works: one loop visits every element once. "sum" keeps a running total
        // and "maxVal" remembers the biggest value seen so far.

        // The array we will scan
        int[] arr = {4, 9, 2, 7, 5};
        int n = arr.length;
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
        System.out.println("Sum: " + sum);
        System.out.println("Max: " + maxVal);
`),
    },
    c: {
      code: C(`    // What it does: adds up all the numbers in the array and finds the largest one.
    // How it works: one loop visits every element once. "sum" keeps a running total
    // and "maxVal" remembers the biggest value seen so far.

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
    printf("Sum: %d\\n", sum);
    printf("Max: %d\\n", maxVal);
`),
    },
  },
  'arr-insert': {
    python: {
      code: `# What it does: inserts the value 99 at position 2 of the array.
# How it works: an array cannot "open a gap" by itself, so every element from
# the end down to position 2 is shifted one place to the right first, then 99
# is written into the free slot and the element count n grows by one.

arr = [10, 20, 30, 40, 50, 0, 0, 0]   # room for 8
# How many slots are currently in use (the array has room for 8)
n = 5
pos = 2        # insert here
value = 99

# Walk backwards from the end so no value is overwritten before it is moved
for i in range(n, pos, -1):
    # Shift one element to the right
    arr[i] = arr[i - 1]
# The gap is now at pos: put the new value there
arr[pos] = value
# One more element is in use
n += 1

# Print the array after the insertion
for i in range(n):
    print(arr[i], end=" ")
print()
`,
    },
    java: {
      code: J(`        // What it does: inserts the value 99 at position 2 of the array.
        // How it works: an array cannot "open a gap" by itself, so every element from
        // the end down to position 2 is shifted one place to the right first, then 99
        // is written into the free slot and the element count n grows by one.

        int[] arr = new int[8];
        int[] start = {10, 20, 30, 40, 50};
        for (int i = 0; i < 5; i++) arr[i] = start[i];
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
        for (int i = 0; i < n; i++) System.out.print(arr[i] + " ");
        System.out.println();
`),
    },
    c: {
      code: C(`    // What it does: inserts the value 99 at position 2 of the array.
    // How it works: an array cannot "open a gap" by itself, so every element from
    // the end down to position 2 is shifted one place to the right first, then 99
    // is written into the free slot and the element count n grows by one.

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
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'arr-delete': {
    python: {
      code: `# What it does: deletes the element at position 1 from the array.
# How it works: every element after position 1 is shifted one place to the left,
# which overwrites the deleted value, then the element count n shrinks by one.

arr = [3, 8, 6, 1, 9, 4]
n = 6
# Index of the element to remove
pos = 1

# Start at the deleted position and stop before the last element
for i in range(pos, n - 1):
    # Pull the next element one place to the left
    arr[i] = arr[i + 1]
# The array now has one element less
n -= 1

# Print what is left
for i in range(n):
    print(arr[i], end=" ")
print()
`,
    },
    java: {
      code: J(`        // What it does: deletes the element at position 1 from the array.
        // How it works: every element after position 1 is shifted one place to the left,
        // which overwrites the deleted value, then the element count n shrinks by one.

        int[] arr = {3, 8, 6, 1, 9, 4};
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
        for (int i = 0; i < n; i++) System.out.print(arr[i] + " ");
        System.out.println();
`),
    },
    c: {
      code: C(`    // What it does: deletes the element at position 1 from the array.
    // How it works: every element after position 1 is shifted one place to the left,
    // which overwrites the deleted value, then the element count n shrinks by one.

    int arr[] = {3, 8, 6, 1, 9, 4};
    int n = 6;
    // Index of the element to remove
    int pos = 1;   /* delete arr[1] */

    // Start at the deleted position and stop before the last element
    for (int i = pos; i < n - 1; i++) {
        // Pull the next element one place to the left
        arr[i] = arr[i + 1];
    }
    // The array now has one element less
    n--;

    // Print what is left
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'arr-reverse': {
    python: {
      code: `# What it does: reverses the array in place (1 2 3 4 5 6 becomes 6 5 4 3 2 1).
# How it works: two pointers start at both ends. Their elements are swapped,
# then the pointers move toward each other until they meet in the middle.

arr = [1, 2, 3, 4, 5, 6]
n = len(arr)
# left starts at the first element, right at the last
left, right = 0, n - 1

# Keep going until the pointers meet
while left < right:
    # Exchange the two outer elements
    arr[left], arr[right] = arr[right], arr[left]
    # Move both pointers one step toward the middle
    left += 1
    right -= 1

# Print the reversed array
for i in range(n):
    print(arr[i], end=" ")
print()
`,
    },
    java: {
      code: J(`        // What it does: reverses the array in place (1 2 3 4 5 6 becomes 6 5 4 3 2 1).
        // How it works: two pointers start at both ends. Their elements are swapped,
        // then the pointers move toward each other until they meet in the middle.

        int[] arr = {1, 2, 3, 4, 5, 6};
        int n = arr.length;
        // left starts at the first element, right at the last
        int left = 0, right = n - 1;

        // Keep going until the pointers meet
        while (left < right) {
            // Exchange the two outer elements
            int temp = arr[left];
            arr[left] = arr[right];
            arr[right] = temp;
            // Move both pointers one step toward the middle
            left++;
            right--;
        }

        // Print the reversed array
        for (int i = 0; i < n; i++) System.out.print(arr[i] + " ");
        System.out.println();
`),
    },
    c: {
      code: C(`    // What it does: reverses the array in place (1 2 3 4 5 6 becomes 6 5 4 3 2 1).
    // How it works: two pointers start at both ends. Their elements are swapped,
    // then the pointers move toward each other until they meet in the middle.

    int arr[] = {1, 2, 3, 4, 5, 6};
    int n = 6;
    // left starts at the first element, right at the last
    int left = 0, right = n - 1;

    // Keep going until the pointers meet
    while (left < right) {
        // Exchange the two outer elements
        int temp = arr[left];
        arr[left] = arr[right];
        arr[right] = temp;
        // Move both pointers one step toward the middle
        left++;
        right--;
    }

    // Print the reversed array
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'linear-search': {
    python: {
      code: `# What it does: asks for a number and prints the index where it appears in the
# array, or -1 if it is not there.
# How it works: check the elements one by one from the start. Stop as soon as
# one equals the target. This works on any array, sorted or not: O(n).

arr = [7, 2, 9, 4, 6, 1]
n = len(arr)
# Read the number to look for (the console asks you)
target = int(input("Enter the number to search: "))

# -1 means "not found yet"
index = -1
# Check every position in order
for i in range(n):
    # Is this the number we want?
    if arr[i] == target:
        # Remember where it was found
        index = i
        # Found it: no need to look further
        break

print(index)
`,
      input: '6',
    },
    java: {
      code: J(`        // What it does: asks for a number and prints the index where it appears in the
        // array, or -1 if it is not there.
        // How it works: check the elements one by one from the start. Stop as soon as
        // one equals the target. This works on any array, sorted or not: O(n).

        Scanner sc = new Scanner(System.in);
        int[] arr = {7, 2, 9, 4, 6, 1};
        int n = arr.length;
        System.out.print("Enter the number to search: ");
        // Read the number to look for (the console asks you)
        int target = sc.nextInt();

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

        System.out.println(index);
`),
      input: '6',
    },
    c: {
      code: C(`    // What it does: asks for a number and prints the index where it appears in the
    // array, or -1 if it is not there.
    // How it works: check the elements one by one from the start. Stop as soon as
    // one equals the target. This works on any array, sorted or not: O(n).

    int arr[] = {7, 2, 9, 4, 6, 1};
    int n = 6;
    int target;
    printf("Enter the number to search: ");
    // Read the number to look for (the console asks you)
    scanf("%d", &target);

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

    printf("%d\\n", index);
`),
      input: '6',
    },
  },
  'binary-search': {
    python: {
      code: `# What it does: asks for a number and finds its index in a SORTED array, or -1.
# How it works: low and high mark the part of the array that can still contain
# the target. Each step looks at the middle element and throws away the half
# that cannot contain the target, so it needs only about log2(n) steps.

arr = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
n = len(arr)
# Read the number to look for (the console asks you)
target = int(input("Enter the number to search: "))

# At first the whole array is the search range
low, high = 0, n - 1
result = -1

# Repeat while the range is not empty
while low <= high:
    # Middle of the range (written this way to avoid overflow)
    mid = low + (high - low) // 2
    # Found the target in the middle
    if arr[mid] == target:
        result = mid
        break
    elif arr[mid] < target:  # Middle is too small: the target can only be on the right
        # Discard the left half, including mid
        low = mid + 1
    else:  # Middle is too big: the target can only be on the left
        # Discard the right half, including mid
        high = mid - 1

print(result)
`,
      input: '23',
    },
    java: {
      code: J(`        // What it does: asks for a number and finds its index in a SORTED array, or -1.
        // How it works: low and high mark the part of the array that can still contain
        // the target. Each step looks at the middle element and throws away the half
        // that cannot contain the target, so it needs only about log2(n) steps.

        Scanner sc = new Scanner(System.in);
        int[] arr = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
        int n = arr.length;
        System.out.print("Enter the number to search: ");
        // Read the number to look for (the console asks you)
        int target = sc.nextInt();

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

        System.out.println(result);
`),
      input: '23',
    },
    c: {
      code: C(`    // What it does: asks for a number and finds its index in a SORTED array, or -1.
    // How it works: low and high mark the part of the array that can still contain
    // the target. Each step looks at the middle element and throws away the half
    // that cannot contain the target, so it needs only about log2(n) steps.

    int arr[] = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
    int n = 10;
    int target;
    printf("Enter the number to search: ");
    // Read the number to look for (the console asks you)
    scanf("%d", &target);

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

    printf("%d\\n", result);
`),
      input: '23',
    },
  },
  'bubble-sort': {
    python: {
      code: `# What it does: sorts the array from smallest to largest with bubble sort.
# How it works: compare each pair of neighbours and swap them if they are in the
# wrong order. After each pass the largest remaining value has "bubbled" to the
# end, so every pass can stop one element earlier. O(n^2) comparisons.

arr = [5, 3, 8, 1, 2]
n = len(arr)

# One pass per element; after pass i the last i elements are already in place
for i in range(n - 1):
    # Compare neighbours up to the part that is not sorted yet
    for j in range(n - i - 1):
        # Left neighbour bigger than right one: wrong order
        if arr[j] > arr[j + 1]:
            # Swap them so the bigger value moves right
            arr[j], arr[j + 1] = arr[j + 1], arr[j]

# Print the sorted array
print(arr)
`,
    },
    java: {
      code: J(`        // What it does: sorts the array from smallest to largest with bubble sort.
        // How it works: compare each pair of neighbours and swap them if they are in the
        // wrong order. After each pass the largest remaining value has "bubbled" to the
        // end, so every pass can stop one element earlier. O(n^2) comparisons.

        int[] arr = {5, 3, 8, 1, 2};
        int n = arr.length;

        // One pass per element; after pass i the last i elements are already in place
        for (int i = 0; i < n - 1; i++) {
            // Compare neighbours up to the part that is not sorted yet
            for (int j = 0; j < n - i - 1; j++) {
                // Left neighbour bigger than right one: wrong order
                if (arr[j] > arr[j + 1]) {
                    // Swap them so the bigger value moves right
                    int temp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = temp;
                }
            }
        }

        // Print the sorted array
        System.out.println(Arrays.toString(arr));
`),
    },
    c: {
      code: C(`    // What it does: sorts the array from smallest to largest with bubble sort.
    // How it works: compare each pair of neighbours and swap them if they are in the
    // wrong order. After each pass the largest remaining value has "bubbled" to the
    // end, so every pass can stop one element earlier. O(n^2) comparisons.

    int arr[] = {5, 3, 8, 1, 2};
    int n = 5;

    // One pass per element; after pass i the last i elements are already in place
    for (int i = 0; i < n - 1; i++) {
        // Compare neighbours up to the part that is not sorted yet
        for (int j = 0; j < n - i - 1; j++) {
            // Left neighbour bigger than right one: wrong order
            if (arr[j] > arr[j + 1]) {
                // Swap them so the bigger value moves right
                int temp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = temp;
            }
        }
    }

    // Print the sorted array
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'selection-sort': {
    python: {
      code: `# What it does: reads n numbers from the console and sorts them with selection sort.
# How it works: for each position i, find the smallest value in the unsorted part
# (from i to the end) and swap it into position i. Only one swap per pass.

# Ask how many numbers will be entered
n = int(input("How many numbers? "))
# Read the numbers into the array
arr = list(map(int, input("Enter them: ").split()))

# Fill positions 0, 1, 2 ... with the right value
for i in range(n - 1):
    # Assume the smallest value of the unsorted part is at i
    minIdx = i
    # Look through the rest of the unsorted part
    for j in range(i + 1, n):
        # Smaller value found?
        if arr[j] < arr[minIdx]:
            # Remember where the new smallest value is
            minIdx = j
    # Move the smallest value into position i
    arr[i], arr[minIdx] = arr[minIdx], arr[i]

# Print the sorted array
print(arr)
`,
      input: '6\n29 10 14 37 13 5',
    },
    java: {
      code: J(`        // What it does: reads n numbers from the console and sorts them with selection sort.
        // How it works: for each position i, find the smallest value in the unsorted part
        // (from i to the end) and swap it into position i. Only one swap per pass.

        Scanner sc = new Scanner(System.in);
        System.out.print("How many numbers? ");
        // Ask how many numbers will be entered
        int n = sc.nextInt();
        int[] arr = new int[n];
        System.out.print("Enter them: ");
        // Read the numbers into the array
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();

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
            int temp = arr[i];
            arr[i] = arr[minIdx];
            arr[minIdx] = temp;
        }

        // Print the sorted array
        System.out.println(Arrays.toString(arr));
`),
      input: '6\n29 10 14 37 13 5',
    },
    c: {
      code: C(`    // What it does: reads n numbers from the console and sorts them with selection sort.
    // How it works: for each position i, find the smallest value in the unsorted part
    // (from i to the end) and swap it into position i. Only one swap per pass.

    int n;
    printf("How many numbers? ");
    // Ask how many numbers will be entered
    scanf("%d", &n);
    int arr[n];
    printf("Enter them: ");
    // Read the numbers into the array
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);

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
        int temp = arr[i];
        arr[i] = arr[minIdx];
        arr[minIdx] = temp;
    }

    // Print the sorted array
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
      input: '6\n29 10 14 37 13 5',
    },
  },
  'insertion-sort': {
    python: {
      code: `# What it does: sorts the array with insertion sort.
# How it works: the left part of the array is kept sorted. Each new element (the
# "key") is taken out, bigger elements are shifted one place right to make room,
# and the key is dropped into the gap, like sorting playing cards in your hand.

arr = [12, 11, 13, 5, 6]
n = len(arr)

# arr[0] alone is already "sorted"; insert the others one by one
for i in range(1, n):
    # Take out the element to insert
    key = arr[i]
    # Start comparing with the element just before it
    j = i - 1
    # While the sorted part has bigger values...
    while j >= 0 and arr[j] > key:
        # ...shift them one place to the right
        arr[j + 1] = arr[j]
        j -= 1
    # Drop the key into the gap
    arr[j + 1] = key

# Print the sorted array
print(arr)
`,
    },
    java: {
      code: J(`        // What it does: sorts the array with insertion sort.
        // How it works: the left part of the array is kept sorted. Each new element (the
        // "key") is taken out, bigger elements are shifted one place right to make room,
        // and the key is dropped into the gap, like sorting playing cards in your hand.

        int[] arr = {12, 11, 13, 5, 6};
        int n = arr.length;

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
        System.out.println(Arrays.toString(arr));
`),
    },
    c: {
      code: C(`    // What it does: sorts the array with insertion sort.
    // How it works: the left part of the array is kept sorted. Each new element (the
    // "key") is taken out, bigger elements are shifted one place right to make room,
    // and the key is dropped into the gap, like sorting playing cards in your hand.

    int arr[] = {12, 11, 13, 5, 6};
    int n = 5;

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
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'merge-sort': {
    python: {
      code: `# What it does: sorts the array with merge sort.
# How it works (divide and conquer): split the array in half, sort each half
# with the same function (recursion), then merge the two sorted halves by
# repeatedly taking the smaller front element. O(n log n). Watch the recursion
# tree to see the splits.

# merge: combine the sorted parts arr[left..mid] and arr[mid+1..right]
def merge(arr, left, mid, right):
    # Copy both halves into temporary arrays L and R
    L = arr[left:mid + 1]
    R = arr[mid + 1:right + 1]
    # i walks through L, j through R, k is where the next value goes in arr
    i, j, k = 0, 0, left
    while i < len(L) and j < len(R):
        # Take the smaller of the two front elements
        if L[i] <= R[j]:
            arr[k] = L[i]
            i += 1
        else:
            arr[k] = R[j]
            j += 1
        k += 1
    # Copy whatever is left in L...
    while i < len(L):
        arr[k] = L[i]
        i += 1
        k += 1
    # ...and whatever is left in R
    while j < len(R):
        arr[k] = R[j]
        j += 1
        k += 1


# mergeSort: sort arr[left..right]
def merge_sort(arr, left, right):
    # Base case: 0 or 1 element is already sorted
    if left >= right:
        return
    # Split point
    mid = left + (right - left) // 2
    # Sort the left half
    merge_sort(arr, left, mid)
    # Sort the right half
    merge_sort(arr, mid + 1, right)
    # Merge the two sorted halves
    merge(arr, left, mid, right)


arr = [38, 27, 43, 3, 9, 82, 10]
# Sort the whole array
merge_sort(arr, 0, len(arr) - 1)
print(arr)
`,
    },
    java: {
      code: J(
        `        int[] arr = {38, 27, 43, 3, 9, 82, 10};
        // Sort the whole array
        mergeSort(arr, 0, arr.length - 1);
        System.out.println(Arrays.toString(arr));
`,
        `    // What it does: sorts the array with merge sort.
    // How it works (divide and conquer): split the array in half, sort each half
    // with the same function (recursion), then merge the two sorted halves by
    // repeatedly taking the smaller front element. O(n log n). Watch the recursion
    // tree to see the splits.

    // merge: combine the sorted parts arr[left..mid] and arr[mid+1..right]
    static void merge(int[] arr, int left, int mid, int right) {
        // Copy both halves into temporary arrays L and R
        int[] L = new int[mid - left + 1];
        int[] R = new int[right - mid];
        for (int i = 0; i < L.length; i++) L[i] = arr[left + i];
        for (int i = 0; i < R.length; i++) R[i] = arr[mid + 1 + i];

        // i walks through L, j through R, k is where the next value goes in arr
        int i = 0, j = 0, k = left;
        while (i < L.length && j < R.length) {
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
        while (i < L.length) { arr[k] = L[i]; i++; k++; }
        // ...and whatever is left in R
        while (j < R.length) { arr[k] = R[j]; j++; k++; }
    }

    // mergeSort: sort arr[left..right]
    static void mergeSort(int[] arr, int left, int right) {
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

`,
      ),
    },
    c: {
      code: C(
        `    int arr[] = {38, 27, 43, 3, 9, 82, 10};
    int n = 7;
    // Sort the whole array
    mergeSort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`,
        `// What it does: sorts the array with merge sort.
// How it works (divide and conquer): split the array in half, sort each half
// with the same function (recursion), then merge the two sorted halves by
// repeatedly taking the smaller front element. O(n log n). Watch the recursion
// tree to see the splits.

// merge: combine the sorted parts arr[left..mid] and arr[mid+1..right]
void merge(int arr[], int left, int mid, int right) {
    int n1 = mid - left + 1, n2 = right - mid;
    // Copy both halves into temporary arrays L and R
    int L[n1], R[n2];
    for (int i = 0; i < n1; i++) L[i] = arr[left + i];
    for (int i = 0; i < n2; i++) R[i] = arr[mid + 1 + i];

    // i walks through L, j through R, k is where the next value goes in arr
    int i = 0, j = 0, k = left;
    while (i < n1 && j < n2) {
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
    while (i < n1) { arr[k] = L[i]; i++; k++; }
    // ...and whatever is left in R
    while (j < n2) { arr[k] = R[j]; j++; k++; }
}

// mergeSort: sort arr[left..right]
void mergeSort(int arr[], int left, int right) {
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

`,
      ),
    },
  },
  'quick-sort': {
    python: {
      code: `# What it does: sorts the array with quick sort.
# How it works: pick a pivot (here the last element) and partition the array so
# everything smaller than the pivot is on its left and everything else on its
# right. The pivot is then in its final place; sort both sides recursively.
# O(n log n) on average.

# partition: place the pivot in its final position and return that position
def partition(arr, low, high):
    # Use the last element as the pivot
    pivot = arr[high]
    # i marks the end of the "smaller than pivot" area
    i = low - 1
    # Look at every element except the pivot
    for j in range(low, high):
        # Smaller than the pivot?
        if arr[j] < pivot:
            # Grow the "smaller" area...
            i += 1
            # ...and move this element into it
            arr[i], arr[j] = arr[j], arr[i]
    # Put the pivot right after the smaller elements
    arr[i + 1], arr[high] = arr[high], arr[i + 1]
    return i + 1


# quickSort: sort arr[low..high]
def quick_sort(arr, low, high):
    # Ranges with 0 or 1 element are already sorted
    if low < high:
        # p is the pivot position
        p = partition(arr, low, high)
        # Sort the part left of the pivot
        quick_sort(arr, low, p - 1)
        # Sort the part right of the pivot
        quick_sort(arr, p + 1, high)


arr = [10, 80, 30, 90, 40, 50, 70]
# Sort the whole array
quick_sort(arr, 0, len(arr) - 1)
print(arr)
`,
    },
    java: {
      code: J(
        `        int[] arr = {10, 80, 30, 90, 40, 50, 70};
        // Sort the whole array
        quickSort(arr, 0, arr.length - 1);
        System.out.println(Arrays.toString(arr));
`,
        `    // What it does: sorts the array with quick sort.
    // How it works: pick a pivot (here the last element) and partition the array so
    // everything smaller than the pivot is on its left and everything else on its
    // right. The pivot is then in its final place; sort both sides recursively.
    // O(n log n) on average.

    // partition: place the pivot in its final position and return that position
    static int partition(int[] arr, int low, int high) {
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
                int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
            }
        }
        // Put the pivot right after the smaller elements
        int t = arr[i + 1]; arr[i + 1] = arr[high]; arr[high] = t;
        return i + 1;
    }

    // quickSort: sort arr[low..high]
    static void quickSort(int[] arr, int low, int high) {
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

`,
      ),
    },
    c: {
      code: C(
        `    int arr[] = {10, 80, 30, 90, 40, 50, 70};
    int n = 7;
    // Sort the whole array
    quickSort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`,
        `// What it does: sorts the array with quick sort.
// How it works: pick a pivot (here the last element) and partition the array so
// everything smaller than the pivot is on its left and everything else on its
// right. The pivot is then in its final place; sort both sides recursively.
// O(n log n) on average.

// partition: place the pivot in its final position and return that position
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
            int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
    }
    // Put the pivot right after the smaller elements
    int t = arr[i + 1]; arr[i + 1] = arr[high]; arr[high] = t;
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

`,
      ),
    },
  },
  'bubble-challenge-oob': {
    python: {
      code: `# Debug challenge: this bubble sort crashes before it finishes.
# Run it, read the error explanation, and fix the bug yourself.

arr = [4, 1, 3, 9, 7]
n = len(arr)

# One pass per element
for i in range(n - 1):
    # Compare neighbours in this pass
    for j in range(n - i):
        # Wrong order? Swap them
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]

print(arr)
`,
    },
    java: {
      code: J(`        // Debug challenge: this bubble sort crashes before it finishes.
        // Run it, read the error explanation, and fix the bug yourself.

        int[] arr = {4, 1, 3, 9, 7};
        int n = arr.length;

        // One pass per element
        for (int i = 0; i < n - 1; i++) {
            // Compare neighbours in this pass
            for (int j = 0; j < n - i; j++) {
                // Wrong order? Swap them
                if (arr[j] > arr[j + 1]) {
                    int temp = arr[j];
                    arr[j] = arr[j + 1];
                    arr[j + 1] = temp;
                }
            }
        }

        System.out.println(Arrays.toString(arr));
`),
    },
    c: {
      code: C(`    // Debug challenge: this bubble sort crashes before it finishes.
    // Run it, read the error explanation, and fix the bug yourself.

    int arr[] = {4, 1, 3, 9, 7};
    int n = 5;

    // One pass per element
    for (int i = 0; i < n - 1; i++) {
        // Compare neighbours in this pass
        for (int j = 0; j < n - i; j++) {
            // Wrong order? Swap them
            if (arr[j] > arr[j + 1]) {
                int temp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = temp;
            }
        }
    }

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
`),
    },
  },
  factorial: {
    python: {
      code: `# What it does: computes 5! = 5 x 4 x 3 x 2 x 1 = 120 with recursion.
# How it works: n! = n x (n - 1)!. The function calls itself with a smaller n
# until it reaches the base case n <= 1. Watch the recursion tree and call stack.

# factorial(n) returns n!
def factorial(n):
    # Base case: 1! = 1 (stops the recursion)
    if n <= 1:
        return 1
    # Recursive case: n! = n x (n - 1)!
    return n * factorial(n - 1)


# Start the recursion
print(factorial(5))
`,
    },
    java: {
      code: J(
        `        // Start the recursion
        System.out.println(factorial(5));
`,
        `    // What it does: computes 5! = 5 x 4 x 3 x 2 x 1 = 120 with recursion.
    // How it works: n! = n x (n - 1)!. The function calls itself with a smaller n
    // until it reaches the base case n <= 1. Watch the recursion tree and call stack.

    // factorial(n) returns n!
    static long factorial(int n) {
        // Base case: 1! = 1 (stops the recursion)
        if (n <= 1) return 1;
        // Recursive case: n! = n x (n - 1)!
        return n * factorial(n - 1);
    }

`,
      ),
    },
    c: {
      code: C(
        `    // Start the recursion
    printf("%lld\\n", factorial(5));
`,
        `// What it does: computes 5! = 5 x 4 x 3 x 2 x 1 = 120 with recursion.
// How it works: n! = n x (n - 1)!. The function calls itself with a smaller n
// until it reaches the base case n <= 1. Watch the recursion tree and call stack.

// factorial(n) returns n!
long long factorial(int n) {
    // Base case: 1! = 1 (stops the recursion)
    if (n <= 1) return 1;
    // Recursive case: n! = n x (n - 1)!
    return n * factorial(n - 1);
}

`,
      ),
    },
  },
  'fibonacci-rec': {
    python: {
      code: `# What it does: computes the 5th Fibonacci number (0 1 1 2 3 5 ...) recursively.
# How it works: fib(n) = fib(n - 1) + fib(n - 2). Each call makes two more calls,
# so the recursion tree shows the same values being computed again and again.
# Compare with "Fibonacci (tabulation)" in Dynamic Programming.

# fib(n) returns the n-th Fibonacci number
def fib(n):
    # Base cases: fib(0) = 0 and fib(1) = 1
    if n <= 1:
        return n
    # Add the two previous Fibonacci numbers
    return fib(n - 1) + fib(n - 2)


# Start the recursion
print(fib(5))
`,
    },
    java: {
      code: J(
        `        // Start the recursion
        System.out.println(fib(5));
`,
        `    // What it does: computes the 5th Fibonacci number (0 1 1 2 3 5 ...) recursively.
    // How it works: fib(n) = fib(n - 1) + fib(n - 2). Each call makes two more calls,
    // so the recursion tree shows the same values being computed again and again.
    // Compare with "Fibonacci (tabulation)" in Dynamic Programming.

    // fib(n) returns the n-th Fibonacci number
    static int fib(int n) {
        // Base cases: fib(0) = 0 and fib(1) = 1
        if (n <= 1) return n;
        // Add the two previous Fibonacci numbers
        return fib(n - 1) + fib(n - 2);
    }

`,
      ),
    },
    c: {
      code: C(
        `    // Start the recursion
    printf("%d\\n", fib(5));
`,
        `// What it does: computes the 5th Fibonacci number (0 1 1 2 3 5 ...) recursively.
// How it works: fib(n) = fib(n - 1) + fib(n - 2). Each call makes two more calls,
// so the recursion tree shows the same values being computed again and again.
// Compare with "Fibonacci (tabulation)" in Dynamic Programming.

// fib(n) returns the n-th Fibonacci number
int fib(int n) {
    // Base cases: fib(0) = 0 and fib(1) = 1
    if (n <= 1) return n;
    // Add the two previous Fibonacci numbers
    return fib(n - 1) + fib(n - 2);
}

`,
      ),
    },
  },
  'stack-basic': {
    python: {
      code: `# What it does: checks whether the brackets in "{[()]}" are balanced.
# How it works: opening brackets are pushed on a stack. Each closing bracket must
# match the bracket on top of the stack, which is then popped. At the end the
# stack must be empty. Last in, first out is exactly what nesting needs.

s = "{[()]}"
# Holds the opening brackets that are still waiting for their partner
st = []
ok = True
# Read the brackets from left to right
for c in s:
    # An opening bracket...
    if c == "(" or c == "[" or c == "{":
        # ...goes on top of the stack
        st.append(c)
    else:
        # A closing bracket with nothing to match: unbalanced
        if not st:
            ok = False
            break
        # Take the most recent opening bracket
        top = st.pop()
        # It must be the same kind as the closing bracket
        if (c == ")" and top != "(") or (c == "]" and top != "[") or (c == "}" and top != "{"):
            ok = False
            break
# Leftover opening brackets mean unbalanced
if st:
    ok = False
print("Balanced" if ok else "Not balanced")
`,
    },
    java: {
      code: J(`        // What it does: checks whether the brackets in "{[()]}" are balanced.
        // How it works: opening brackets are pushed on a stack. Each closing bracket must
        // match the bracket on top of the stack, which is then popped. At the end the
        // stack must be empty. Last in, first out is exactly what nesting needs.

        String s = "{[()]}";
        // Holds the opening brackets that are still waiting for their partner
        Stack<Character> st = new Stack<>();
        boolean ok = true;
        // Read the brackets from left to right
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            // An opening bracket...
            if (c == '(' || c == '[' || c == '{') {
                // ...goes on top of the stack
                st.push(c);
            } else {
                // A closing bracket with nothing to match: unbalanced
                if (st.isEmpty()) { ok = false; break; }
                // Take the most recent opening bracket
                char top = st.pop();
                // It must be the same kind as the closing bracket
                if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {
                    ok = false;
                    break;
                }
            }
        }
        // Leftover opening brackets mean unbalanced
        if (!st.isEmpty()) ok = false;
        System.out.println(ok ? "Balanced" : "Not balanced");
`),
    },
  },
  'queue-basic': {
    python: {
      code: `# What it does: puts 10, 20, 30, 40 in a queue and takes them out again.
# How it works: a queue is first in, first out. Values join at the back
# (enqueue) and leave from the front (dequeue), so they come out in the same
# order they went in.

# An empty queue
queue = []
# Add the values at the back
for x in [10, 20, 30, 40]:
    queue.append(x)          # enqueue at the back

# Until the queue is empty...
while queue:
    # ...take the value at the front and print it
    print(queue.pop(0), end=" ")
print()
`,
    },
    java: {
      code: J(`        // What it does: puts 10, 20, 30, 40 in a queue and takes them out again.
        // How it works: a queue is first in, first out. Values join at the back
        // (enqueue) and leave from the front (dequeue), so they come out in the same
        // order they went in.

        // An empty queue
        Queue<Integer> q = new LinkedList<>();
        // Add the values at the back
        q.add(10);
        q.add(20);
        q.add(30);
        q.add(40);

        // Until the queue is empty...
        while (!q.isEmpty()) {
            // ...take the value at the front and print it
            System.out.print(q.poll() + " ");
        }
        System.out.println();
`),
    },
  },
  'dp-fib': {
    python: {
      code: `# What it does: computes the 10th Fibonacci number (55) with dynamic programming.
# How it works (tabulation): dp[i] holds fib(i). Fill the table from the bottom
# up using dp[i] = dp[i - 1] + dp[i - 2], so every value is computed exactly
# once, unlike the recursive version.

n = 10
# One table slot for each Fibonacci number 0..n
dp = [0] * (n + 1)
# The two starting values
dp[0] = 0
dp[1] = 1
# Fill the rest of the table in order
for i in range(2, n + 1):
    # Each value is the sum of the two before it
    dp[i] = dp[i - 1] + dp[i - 2]
print(dp[n])
`,
    },
    java: {
      code: J(`        // What it does: computes the 10th Fibonacci number (55) with dynamic programming.
        // How it works (tabulation): dp[i] holds fib(i). Fill the table from the bottom
        // up using dp[i] = dp[i - 1] + dp[i - 2], so every value is computed exactly
        // once, unlike the recursive version.

        int n = 10;
        // One table slot for each Fibonacci number 0..n
        long[] dp = new long[n + 1];
        // The two starting values
        dp[0] = 0;
        dp[1] = 1;
        // Fill the rest of the table in order
        for (int i = 2; i <= n; i++) {
            // Each value is the sum of the two before it
            dp[i] = dp[i - 1] + dp[i - 2];
        }
        System.out.println(dp[n]);
`),
    },
    c: {
      code: C(`    // What it does: computes the 10th Fibonacci number (55) with dynamic programming.
    // How it works (tabulation): dp[i] holds fib(i). Fill the table from the bottom
    // up using dp[i] = dp[i - 1] + dp[i - 2], so every value is computed exactly
    // once, unlike the recursive version.

    int n = 10;
    // One table slot for each Fibonacci number 0..n
    long long dp[11];
    // The two starting values
    dp[0] = 0;
    dp[1] = 1;
    // Fill the rest of the table in order
    for (int i = 2; i <= n; i++) {
        // Each value is the sum of the two before it
        dp[i] = dp[i - 1] + dp[i - 2];
    }
    printf("%lld\\n", dp[n]);
`),
    },
  },
};

/** starter shown when a lesson has no hand-written version in the chosen language */
export const BLANK: Record<Lang, string> = {
  cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    \n    return 0;\n}\n',
  c: '#include <stdio.h>\n\nint main() {\n    \n    return 0;\n}\n',
  java: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        \n    }\n}\n',
  python: '# write your Python code here\n',
};

/** Playground starters: small programs that read their data from the console */
export const PLAYGROUNDS: Record<Exclude<Lang, 'cpp'>, string> = {
  python: `# Playground: reads how many numbers you want, then the numbers, and sorts them.
# Press Run and type your input in the console when it asks. Change anything!

n = int(input("How many numbers? "))
# Read the numbers
arr = list(map(int, input("Enter them: ").split()))

# For every position i...
for i in range(n):
    for j in range(i + 1, n):
        # ...swap in any later value that is smaller
        if arr[i] > arr[j]:
            arr[i], arr[j] = arr[j], arr[i]

print("Sorted:", arr)
`,
  java: `// Playground: reads how many numbers you want, then the numbers, and sorts them.
// Press Run and type your input in the console when it asks. Change anything!

import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("How many numbers? ");
        int n = sc.nextInt();
        int[] arr = new int[n];
        System.out.print("Enter them: ");
        // Read the numbers
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();

        // For every position i...
        for (int i = 0; i < n; i++) {
            for (int j = i + 1; j < n; j++) {
                // ...swap in any later value that is smaller
                if (arr[i] > arr[j]) {
                    int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
                }
            }
        }
        System.out.println("Sorted: " + Arrays.toString(arr));
    }
}
`,
  c: `// Playground: reads how many numbers you want, then the numbers, and sorts them.
// Press Run and type your input in the console when it asks. Change anything!

#include <stdio.h>

int main() {
    int n;
    printf("How many numbers? ");
    scanf("%d", &n);
    int arr[n];
    printf("Enter them: ");
    // Read the numbers
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);

    // For every position i...
    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
            // ...swap in any later value that is smaller
            if (arr[i] > arr[j]) {
                int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
            }
        }
    }
    printf("Sorted:");
    for (int i = 0; i < n; i++) printf(" %d", arr[i]);
    printf("\\n");
    return 0;
}
`,
};
