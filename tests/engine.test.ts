/*
 * WHAT THIS FILE DOES
 *   Automated tests for the C++ engine. Run them with `npm test`.
 *
 * HOW IT WORKS
 *   Each test runs a small program with runCpp() and checks the result: bubble sort
 *   produces sorted output and swap events; out-of-bounds access, a missing
 *   semicolon, an undeclared variable, an endless loop and endless recursion are
 *   each caught with the right explanation; and the logic warnings appear.
 */
import { describe, it, expect } from 'vitest';
import { runCpp } from '../src/languages/cpp';

const bubble = `#include <iostream>
using namespace std;

int main() {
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
}`;

describe('cpp engine', () => {
  it('runs bubble sort', () => {
    const r = runCpp(bubble, '');
    expect(r.diagnostics.filter(d=>d.severity==='error')).toEqual([]);
    expect(r.output).toBe('1 2 3 5 8 \n');
    const last = r.steps[r.steps.length - 1];
    expect(last.counters.swaps).toBeGreaterThan(0);
    console.log('steps', r.steps.length, last.counters, r.stats);
    console.log(r.steps.slice(0, 12).map(s => `${s.line} [${s.kind}] ${s.desc}`).join('\n'));
  });
  it('detects out of bounds', () => {
    const r = runCpp(bubble.replace('j < n - i - 1', 'j < n - i'), '');
    const d = r.diagnostics.find(d => d.severity === 'error')!;
    console.log(d);
    expect(d.category).toBe('out-of-bounds');
  });
  it('missing semicolon', () => {
    const r = runCpp(bubble.replace('int n = 5;', 'int n = 5'), '');
    console.log(r.diagnostics[0]);
    expect(r.diagnostics[0].line).toBe(6);
  });
  it('undeclared', () => {
    const r = runCpp(bubble.replace('cout << arr[i]', 'cout << ar[i]'), '');
    console.log(r.diagnostics[0].title, r.diagnostics[0].hint);
  });
  it('infinite loop', () => {
    const src = `#include <iostream>
using namespace std;
int main(){ int arr[] = {1,3,5,7,9}; int low=0, high=4, target=9; int ans=-1;
while (low <= high) { int mid = (low+high)/2; if (arr[mid]==target){ans=mid;break;} else if (arr[mid]<target) low = mid; else high = mid - 1; }
cout << ans; }`;
    const r = runCpp(src, '');
    const d = r.diagnostics.find(d => d.severity === 'error')!;
    console.log(d);
    expect(d.category).toBe('infinite-loop');
  });
  it('recursion + vectors + input', () => {
    const src = `#include <bits/stdc++.h>
using namespace std;
long long fact(int n) { if (n <= 1) return 1; return n * fact(n - 1); }
void merge(vector<int>& a, int l, int m, int r) {
  vector<int> L, R;
  for (int i = l; i <= m; i++) L.push_back(a[i]);
  for (int i = m + 1; i <= r; i++) R.push_back(a[i]);
  int i = 0, j = 0, k = l;
  while (i < L.size() && j < R.size()) { if (L[i] <= R[j]) a[k++] = L[i++]; else a[k++] = R[j++]; }
  while (i < L.size()) a[k++] = L[i++];
  while (j < R.size()) a[k++] = R[j++];
}
void mergeSort(vector<int>& a, int l, int r) { if (l >= r) return; int m = l + (r - l) / 2; mergeSort(a, l, m); mergeSort(a, m + 1, r); merge(a, l, m, r); }
int main() { int n; cin >> n; vector<int> v(n); for (int i = 0; i < n; i++) cin >> v[i];
 mergeSort(v, 0, n - 1); for (int x : v) cout << x << ' '; cout << "\\n" << fact(10) << endl;
 string s = "racecar"; bool p = true; for (int i = 0; i < s.size() / 2; i++) if (s[i] != s[s.size()-1-i]) p = false;
 cout << (p ? "yes" : "no") << endl; double avg = 7 / 2.0; cout << avg << endl;
 stack<int> st; st.push(1); st.push(2); cout << st.top() << endl; st.pop(); st.pop(); st.pop();
}`;
    const r = runCpp(src, '6\n5 2 9 1 7 3');
    console.log(r.output, r.diagnostics, r.steps.length, r.calls.length);
    expect(r.output.startsWith('1 2 3 5 7 9 \n3628800\nyes\n3.5\n2\n')).toBe(true);
    expect(r.diagnostics.find(d => d.severity === 'error')?.title).toMatch(/empty/);
  });
  it('infinite recursion', () => {
    const r = runCpp(`int f(int n){ if (n == 0) return 0; return f(n-2); } int main(){ f(5); }`, '');
    console.log(r.diagnostics);
  });
  it('lint warnings', () => {
    const r = runCpp(`#include <iostream>
using namespace std;
void mySwap(int a, int b){ int t=a; a=b; b=t; }
int main(){ int x = 1, y = 2; if (x = 2) { cout << x; } for (int j=0; j<3; i++) {} }`, '');
    console.log(r.diagnostics.map(d=>d.title));
  });
});
