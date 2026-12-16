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
      code: `arr = [4, 9, 2, 7, 5]
n = len(arr)
total = 0
maxVal = arr[0]

for i in range(n):
    total += arr[i]
    if arr[i] > maxVal:
        maxVal = arr[i]

print("Sum:", total)
print("Max:", maxVal)
`,
    },
    java: {
      code: J(`        int[] arr = {4, 9, 2, 7, 5};
        int n = arr.length;
        int sum = 0;
        int maxVal = arr[0];

        for (int i = 0; i < n; i++) {
            sum += arr[i];
            if (arr[i] > maxVal) {
                maxVal = arr[i];
            }
        }

        System.out.println("Sum: " + sum);
        System.out.println("Max: " + maxVal);
`),
    },
    c: {
      code: C(`    int arr[] = {4, 9, 2, 7, 5};
    int n = 5;
    int sum = 0;
    int maxVal = arr[0];

    for (int i = 0; i < n; i++) {
        sum += arr[i];
        if (arr[i] > maxVal) {
            maxVal = arr[i];
        }
    }

    printf("Sum: %d\\n", sum);
    printf("Max: %d\\n", maxVal);
`),
    },
  },
  'arr-insert': {
    python: {
      code: `arr = [10, 20, 30, 40, 50, 0, 0, 0]   # room for 8
n = 5          # current number of elements
pos = 2        # insert here
value = 99

# shift elements one step to the right, starting from the end
for i in range(n, pos, -1):
    arr[i] = arr[i - 1]
arr[pos] = value
n += 1

for i in range(n):
    print(arr[i], end=" ")
print()
`,
    },
    java: {
      code: J(`        int[] arr = new int[8];
        int[] start = {10, 20, 30, 40, 50};
        for (int i = 0; i < 5; i++) arr[i] = start[i];
        int n = 5;          // current number of elements
        int pos = 2;        // insert here
        int value = 99;

        // shift elements one step to the right, starting from the end
        for (int i = n; i > pos; i--) {
            arr[i] = arr[i - 1];
        }
        arr[pos] = value;
        n++;

        for (int i = 0; i < n; i++) System.out.print(arr[i] + " ");
        System.out.println();
`),
    },
    c: {
      code: C(`    int arr[8] = {10, 20, 30, 40, 50};
    int n = 5;          // current number of elements
    int pos = 2;        // insert here
    int value = 99;

    // shift elements one step to the right, starting from the end
    for (int i = n; i > pos; i--) {
        arr[i] = arr[i - 1];
    }
    arr[pos] = value;
    n++;

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'arr-delete': {
    python: {
      code: `arr = [3, 8, 6, 1, 9, 4]
n = 6
pos = 1   # delete arr[1]

for i in range(pos, n - 1):
    arr[i] = arr[i + 1]
n -= 1

for i in range(n):
    print(arr[i], end=" ")
print()
`,
    },
    java: {
      code: J(`        int[] arr = {3, 8, 6, 1, 9, 4};
        int n = 6;
        int pos = 1;   // delete arr[1]

        for (int i = pos; i < n - 1; i++) {
            arr[i] = arr[i + 1];
        }
        n--;

        for (int i = 0; i < n; i++) System.out.print(arr[i] + " ");
        System.out.println();
`),
    },
    c: {
      code: C(`    int arr[] = {3, 8, 6, 1, 9, 4};
    int n = 6;
    int pos = 1;   /* delete arr[1] */

    for (int i = pos; i < n - 1; i++) {
        arr[i] = arr[i + 1];
    }
    n--;

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'arr-reverse': {
    python: {
      code: `arr = [1, 2, 3, 4, 5, 6]
n = len(arr)
left, right = 0, n - 1

while left < right:
    arr[left], arr[right] = arr[right], arr[left]
    left += 1
    right -= 1

for i in range(n):
    print(arr[i], end=" ")
print()
`,
    },
    java: {
      code: J(`        int[] arr = {1, 2, 3, 4, 5, 6};
        int n = arr.length;
        int left = 0, right = n - 1;

        while (left < right) {
            int temp = arr[left];
            arr[left] = arr[right];
            arr[right] = temp;
            left++;
            right--;
        }

        for (int i = 0; i < n; i++) System.out.print(arr[i] + " ");
        System.out.println();
`),
    },
    c: {
      code: C(`    int arr[] = {1, 2, 3, 4, 5, 6};
    int n = 6;
    int left = 0, right = n - 1;

    while (left < right) {
        int temp = arr[left];
        arr[left] = arr[right];
        arr[right] = temp;
        left++;
        right--;
    }

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'linear-search': {
    python: {
      code: `arr = [7, 2, 9, 4, 6, 1]
n = len(arr)
target = int(input("Enter the number to search: "))

index = -1
for i in range(n):
    if arr[i] == target:
        index = i
        break

print(index)
`,
      input: '6',
    },
    java: {
      code: J(`        Scanner sc = new Scanner(System.in);
        int[] arr = {7, 2, 9, 4, 6, 1};
        int n = arr.length;
        System.out.print("Enter the number to search: ");
        int target = sc.nextInt();

        int index = -1;
        for (int i = 0; i < n; i++) {
            if (arr[i] == target) {
                index = i;
                break;
            }
        }

        System.out.println(index);
`),
      input: '6',
    },
    c: {
      code: C(`    int arr[] = {7, 2, 9, 4, 6, 1};
    int n = 6;
    int target;
    printf("Enter the number to search: ");
    scanf("%d", &target);

    int index = -1;
    for (int i = 0; i < n; i++) {
        if (arr[i] == target) {
            index = i;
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
      code: `arr = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]
n = len(arr)
target = int(input("Enter the number to search: "))

low, high = 0, n - 1
result = -1

while low <= high:
    mid = low + (high - low) // 2
    if arr[mid] == target:
        result = mid
        break
    elif arr[mid] < target:
        low = mid + 1
    else:
        high = mid - 1

print(result)
`,
      input: '23',
    },
    java: {
      code: J(`        Scanner sc = new Scanner(System.in);
        int[] arr = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
        int n = arr.length;
        System.out.print("Enter the number to search: ");
        int target = sc.nextInt();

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

        System.out.println(result);
`),
      input: '23',
    },
    c: {
      code: C(`    int arr[] = {2, 5, 8, 12, 16, 23, 38, 56, 72, 91};
    int n = 10;
    int target;
    printf("Enter the number to search: ");
    scanf("%d", &target);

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

    printf("%d\\n", result);
`),
      input: '23',
    },
  },
  'bubble-sort': {
    python: {
      code: `arr = [5, 3, 8, 1, 2]
n = len(arr)

for i in range(n - 1):
    for j in range(n - i - 1):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]

print(arr)
`,
    },
    java: {
      code: J(`        int[] arr = {5, 3, 8, 1, 2};
        int n = arr.length;

        for (int i = 0; i < n - 1; i++) {
            for (int j = 0; j < n - i - 1; j++) {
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
      code: C(`    int arr[] = {5, 3, 8, 1, 2};
    int n = 5;

    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                int temp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = temp;
            }
        }
    }

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'selection-sort': {
    python: {
      code: `n = int(input("How many numbers? "))
arr = list(map(int, input("Enter them: ").split()))

for i in range(n - 1):
    minIdx = i
    for j in range(i + 1, n):
        if arr[j] < arr[minIdx]:
            minIdx = j
    arr[i], arr[minIdx] = arr[minIdx], arr[i]

print(arr)
`,
      input: '6\n29 10 14 37 13 5',
    },
    java: {
      code: J(`        Scanner sc = new Scanner(System.in);
        System.out.print("How many numbers? ");
        int n = sc.nextInt();
        int[] arr = new int[n];
        System.out.print("Enter them: ");
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();

        for (int i = 0; i < n - 1; i++) {
            int minIdx = i;
            for (int j = i + 1; j < n; j++) {
                if (arr[j] < arr[minIdx]) {
                    minIdx = j;
                }
            }
            int temp = arr[i];
            arr[i] = arr[minIdx];
            arr[minIdx] = temp;
        }

        System.out.println(Arrays.toString(arr));
`),
      input: '6\n29 10 14 37 13 5',
    },
    c: {
      code: C(`    int n;
    printf("How many numbers? ");
    scanf("%d", &n);
    int arr[n];
    printf("Enter them: ");
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);

    for (int i = 0; i < n - 1; i++) {
        int minIdx = i;
        for (int j = i + 1; j < n; j++) {
            if (arr[j] < arr[minIdx]) {
                minIdx = j;
            }
        }
        int temp = arr[i];
        arr[i] = arr[minIdx];
        arr[minIdx] = temp;
    }

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
      input: '6\n29 10 14 37 13 5',
    },
  },
  'insertion-sort': {
    python: {
      code: `arr = [12, 11, 13, 5, 6]
n = len(arr)

for i in range(1, n):
    key = arr[i]
    j = i - 1
    while j >= 0 and arr[j] > key:
        arr[j + 1] = arr[j]
        j -= 1
    arr[j + 1] = key

print(arr)
`,
    },
    java: {
      code: J(`        int[] arr = {12, 11, 13, 5, 6};
        int n = arr.length;

        for (int i = 1; i < n; i++) {
            int key = arr[i];
            int j = i - 1;
            while (j >= 0 && arr[j] > key) {
                arr[j + 1] = arr[j];
                j--;
            }
            arr[j + 1] = key;
        }

        System.out.println(Arrays.toString(arr));
`),
    },
    c: {
      code: C(`    int arr[] = {12, 11, 13, 5, 6};
    int n = 5;

    for (int i = 1; i < n; i++) {
        int key = arr[i];
        int j = i - 1;
        while (j >= 0 && arr[j] > key) {
            arr[j + 1] = arr[j];
            j--;
        }
        arr[j + 1] = key;
    }

    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`),
    },
  },
  'merge-sort': {
    python: {
      code: `def merge(arr, left, mid, right):
    L = arr[left:mid + 1]
    R = arr[mid + 1:right + 1]
    i, j, k = 0, 0, left
    while i < len(L) and j < len(R):
        if L[i] <= R[j]:
            arr[k] = L[i]
            i += 1
        else:
            arr[k] = R[j]
            j += 1
        k += 1
    while i < len(L):
        arr[k] = L[i]
        i += 1
        k += 1
    while j < len(R):
        arr[k] = R[j]
        j += 1
        k += 1


def merge_sort(arr, left, right):
    if left >= right:
        return
    mid = left + (right - left) // 2
    merge_sort(arr, left, mid)
    merge_sort(arr, mid + 1, right)
    merge(arr, left, mid, right)


arr = [38, 27, 43, 3, 9, 82, 10]
merge_sort(arr, 0, len(arr) - 1)
print(arr)
`,
    },
    java: {
      code: J(
        `        int[] arr = {38, 27, 43, 3, 9, 82, 10};
        mergeSort(arr, 0, arr.length - 1);
        System.out.println(Arrays.toString(arr));
`,
        `    static void merge(int[] arr, int left, int mid, int right) {
        int[] L = new int[mid - left + 1];
        int[] R = new int[right - mid];
        for (int i = 0; i < L.length; i++) L[i] = arr[left + i];
        for (int i = 0; i < R.length; i++) R[i] = arr[mid + 1 + i];

        int i = 0, j = 0, k = left;
        while (i < L.length && j < R.length) {
            if (L[i] <= R[j]) {
                arr[k] = L[i];
                i++;
            } else {
                arr[k] = R[j];
                j++;
            }
            k++;
        }
        while (i < L.length) { arr[k] = L[i]; i++; k++; }
        while (j < R.length) { arr[k] = R[j]; j++; k++; }
    }

    static void mergeSort(int[] arr, int left, int right) {
        if (left >= right) return;
        int mid = left + (right - left) / 2;
        mergeSort(arr, left, mid);
        mergeSort(arr, mid + 1, right);
        merge(arr, left, mid, right);
    }

`,
      ),
    },
    c: {
      code: C(
        `    int arr[] = {38, 27, 43, 3, 9, 82, 10};
    int n = 7;
    mergeSort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`,
        `void merge(int arr[], int left, int mid, int right) {
    int n1 = mid - left + 1, n2 = right - mid;
    int L[n1], R[n2];
    for (int i = 0; i < n1; i++) L[i] = arr[left + i];
    for (int i = 0; i < n2; i++) R[i] = arr[mid + 1 + i];

    int i = 0, j = 0, k = left;
    while (i < n1 && j < n2) {
        if (L[i] <= R[j]) {
            arr[k] = L[i];
            i++;
        } else {
            arr[k] = R[j];
            j++;
        }
        k++;
    }
    while (i < n1) { arr[k] = L[i]; i++; k++; }
    while (j < n2) { arr[k] = R[j]; j++; k++; }
}

void mergeSort(int arr[], int left, int right) {
    if (left >= right) return;
    int mid = left + (right - left) / 2;
    mergeSort(arr, left, mid);
    mergeSort(arr, mid + 1, right);
    merge(arr, left, mid, right);
}

`,
      ),
    },
  },
  'quick-sort': {
    python: {
      code: `def partition(arr, low, high):
    pivot = arr[high]
    i = low - 1
    for j in range(low, high):
        if arr[j] < pivot:
            i += 1
            arr[i], arr[j] = arr[j], arr[i]
    arr[i + 1], arr[high] = arr[high], arr[i + 1]
    return i + 1


def quick_sort(arr, low, high):
    if low < high:
        p = partition(arr, low, high)
        quick_sort(arr, low, p - 1)
        quick_sort(arr, p + 1, high)


arr = [10, 80, 30, 90, 40, 50, 70]
quick_sort(arr, 0, len(arr) - 1)
print(arr)
`,
    },
    java: {
      code: J(
        `        int[] arr = {10, 80, 30, 90, 40, 50, 70};
        quickSort(arr, 0, arr.length - 1);
        System.out.println(Arrays.toString(arr));
`,
        `    static int partition(int[] arr, int low, int high) {
        int pivot = arr[high];
        int i = low - 1;
        for (int j = low; j < high; j++) {
            if (arr[j] < pivot) {
                i++;
                int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
            }
        }
        int t = arr[i + 1]; arr[i + 1] = arr[high]; arr[high] = t;
        return i + 1;
    }

    static void quickSort(int[] arr, int low, int high) {
        if (low < high) {
            int p = partition(arr, low, high);
            quickSort(arr, low, p - 1);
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
    quickSort(arr, 0, n - 1);
    for (int i = 0; i < n; i++) printf("%d ", arr[i]);
    printf("\\n");
`,
        `int partition(int arr[], int low, int high) {
    int pivot = arr[high];
    int i = low - 1;
    for (int j = low; j < high; j++) {
        if (arr[j] < pivot) {
            i++;
            int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
    }
    int t = arr[i + 1]; arr[i + 1] = arr[high]; arr[high] = t;
    return i + 1;
}

void quickSort(int arr[], int low, int high) {
    if (low < high) {
        int p = partition(arr, low, high);
        quickSort(arr, low, p - 1);
        quickSort(arr, p + 1, high);
    }
}

`,
      ),
    },
  },
  'bubble-challenge-oob': {
    python: {
      code: `arr = [4, 1, 3, 9, 7]
n = len(arr)

for i in range(n - 1):
    for j in range(n - i):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]

print(arr)
`,
    },
    java: {
      code: J(`        int[] arr = {4, 1, 3, 9, 7};
        int n = arr.length;

        for (int i = 0; i < n - 1; i++) {
            for (int j = 0; j < n - i; j++) {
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
      code: C(`    int arr[] = {4, 1, 3, 9, 7};
    int n = 5;

    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i; j++) {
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
      code: `def factorial(n):
    if n <= 1:
        return 1
    return n * factorial(n - 1)


print(factorial(5))
`,
    },
    java: {
      code: J(
        `        System.out.println(factorial(5));
`,
        `    static long factorial(int n) {
        if (n <= 1) return 1;
        return n * factorial(n - 1);
    }

`,
      ),
    },
    c: {
      code: C(
        `    printf("%lld\\n", factorial(5));
`,
        `long long factorial(int n) {
    if (n <= 1) return 1;
    return n * factorial(n - 1);
}

`,
      ),
    },
  },
  'fibonacci-rec': {
    python: {
      code: `def fib(n):
    if n <= 1:
        return n
    return fib(n - 1) + fib(n - 2)


print(fib(5))
`,
    },
    java: {
      code: J(
        `        System.out.println(fib(5));
`,
        `    static int fib(int n) {
        if (n <= 1) return n;
        return fib(n - 1) + fib(n - 2);
    }

`,
      ),
    },
    c: {
      code: C(
        `    printf("%d\\n", fib(5));
`,
        `int fib(int n) {
    if (n <= 1) return n;
    return fib(n - 1) + fib(n - 2);
}

`,
      ),
    },
  },
  'stack-basic': {
    python: {
      code: `s = "{[()]}"
st = []
ok = True
for c in s:
    if c == "(" or c == "[" or c == "{":
        st.append(c)
    else:
        if not st:
            ok = False
            break
        top = st.pop()
        if (c == ")" and top != "(") or (c == "]" and top != "[") or (c == "}" and top != "{"):
            ok = False
            break
if st:
    ok = False
print("Balanced" if ok else "Not balanced")
`,
    },
    java: {
      code: J(`        String s = "{[()]}";
        Stack<Character> st = new Stack<>();
        boolean ok = true;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '(' || c == '[' || c == '{') {
                st.push(c);
            } else {
                if (st.isEmpty()) { ok = false; break; }
                char top = st.pop();
                if ((c == ')' && top != '(') || (c == ']' && top != '[') || (c == '}' && top != '{')) {
                    ok = false;
                    break;
                }
            }
        }
        if (!st.isEmpty()) ok = false;
        System.out.println(ok ? "Balanced" : "Not balanced");
`),
    },
  },
  'queue-basic': {
    python: {
      code: `queue = []
for x in [10, 20, 30, 40]:
    queue.append(x)          # enqueue at the back

while queue:
    print(queue.pop(0), end=" ")   # dequeue from the front
print()
`,
    },
    java: {
      code: J(`        Queue<Integer> q = new LinkedList<>();
        q.add(10);
        q.add(20);
        q.add(30);
        q.add(40);

        while (!q.isEmpty()) {
            System.out.print(q.poll() + " ");
        }
        System.out.println();
`),
    },
  },
  'dp-fib': {
    python: {
      code: `n = 10
dp = [0] * (n + 1)
dp[0] = 0
dp[1] = 1
for i in range(2, n + 1):
    dp[i] = dp[i - 1] + dp[i - 2]
print(dp[n])
`,
    },
    java: {
      code: J(`        int n = 10;
        long[] dp = new long[n + 1];
        dp[0] = 0;
        dp[1] = 1;
        for (int i = 2; i <= n; i++) {
            dp[i] = dp[i - 1] + dp[i - 2];
        }
        System.out.println(dp[n]);
`),
    },
    c: {
      code: C(`    int n = 10;
    long long dp[11];
    dp[0] = 0;
    dp[1] = 1;
    for (int i = 2; i <= n; i++) {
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
  python: `n = int(input("How many numbers? "))
arr = list(map(int, input("Enter them: ").split()))

for i in range(n):
    for j in range(i + 1, n):
        if arr[i] > arr[j]:
            arr[i], arr[j] = arr[j], arr[i]

print("Sorted:", arr)
`,
  java: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("How many numbers? ");
        int n = sc.nextInt();
        int[] arr = new int[n];
        System.out.print("Enter them: ");
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();

        for (int i = 0; i < n; i++) {
            for (int j = i + 1; j < n; j++) {
                if (arr[i] > arr[j]) {
                    int t = arr[i]; arr[i] = arr[j]; arr[j] = t;
                }
            }
        }
        System.out.println("Sorted: " + Arrays.toString(arr));
    }
}
`,
  c: `#include <stdio.h>

int main() {
    int n;
    printf("How many numbers? ");
    scanf("%d", &n);
    int arr[n];
    printf("Enter them: ");
    for (int i = 0; i < n; i++) scanf("%d", &arr[i]);

    for (int i = 0; i < n; i++) {
        for (int j = i + 1; j < n; j++) {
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
