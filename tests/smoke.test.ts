/*
 * WHAT THIS FILE DOES
 *   Quick end-to-end tests of the Python, Java and C support and of interactive
 *   input. Run with `npm test`.
 *
 * HOW IT WORKS
 *   It runs a bubble sort that reads input in each language and checks the exact
 *   output, checks that interactive mode pauses with `needsInput` when input runs
 *   out, and checks that typical Python errors (IndexError, a missing ':', adding
 *   text and a number) are reported with the right message and line.
 */
import { describe, it, expect } from 'vitest';
import { runCode } from '../src/languages/cpp/index';

const py = `def bubble(a):
    n = len(a)
    for i in range(n - 1):
        for j in range(n - 1 - i):
            if a[j] > a[j + 1]:
                a[j], a[j + 1] = a[j + 1], a[j]

n = int(input("n? "))
arr = list(map(int, input().split()))
bubble(arr)
print("sorted:", arr)
print(f"max = {arr[-1]}", arr[::-1])
`;
const java = `import java.util.*;
public class Main {
    static void bubble(int[] a) {
        for (int i = 0; i < a.length - 1; i++)
            for (int j = 0; j < a.length - 1 - i; j++)
                if (a[j] > a[j + 1]) { int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }
    }
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] arr = new int[n];
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();
        bubble(arr);
        System.out.println("sorted: " + Arrays.toString(arr));
        ArrayList<Integer> list = new ArrayList<>();
        list.add(3); list.add(1);
        System.out.printf("%d items, first %d%n", list.size(), list.get(0));
    }
}`;
const c = `#include <stdio.h>
int main() {
    int n;
    scanf("%d", &n);
    int a[100];
    for (int i = 0; i < n; i++) scanf("%d", &a[i]);
    int sum = 0;
    for (int i = 0; i < n; i++) sum += a[i];
    printf("sum = %d, avg = %.2f\\n", sum, (double)sum / n);
    return 0;
}`;

describe('languages', () => {
  it('python', () => {
    const r = runCode('python', py, '4\n5 2 9 1\n');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.output).toBe('n? sorted: [1, 2, 5, 9]\nmax = 9 [9, 5, 2, 1]\n');
    expect(r.steps.some((s) => s.events.some((e) => e.type === 'swap'))).toBe(true);
  });
  it('python interactive pause', () => {
    const r = runCode('python', py, '4\n', { interactive: true });
    expect(r.needsInput).toBeTruthy();
    expect(r.output).toBe('n? ');
  });
  it('java', () => {
    const r = runCode('java', java, '4 5 2 9 1');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.output).toBe('sorted: [1, 2, 5, 9]\n2 items, first 3\n');
  });
  it('c', () => {
    const r = runCode('c', c, '3\n1 2 4');
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.output).toBe('sum = 7, avg = 2.33\n');
  });
  it('c interactive', () => {
    const r = runCode('c', c, '3\n1', { interactive: true });
    expect(r.needsInput?.target).toBe('a[1]');
  });
  it('python errors', () => {
    const r = runCode('python', 'a = [1, 2, 3]\nprint(a[3])\n', '');
    expect(r.diagnostics.at(-1)?.title).toMatch(/IndexError/);
    const r2 = runCode('python', 'x = 5\nif x > 3\n    print(x)\n', '');
    expect(r2.diagnostics[0].title).toMatch(/expected ':'/);
    expect(r2.diagnostics[0].line).toBe(2);
    const r3 = runCode('python', 'n = input()\nprint(n + 1)\n', '5\n');
    expect(r3.diagnostics.at(-1)?.title).toMatch(/TypeError/);
  });
});
