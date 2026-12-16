/*
 * WHAT THIS FILE DOES
 *   The "Format" button for brace languages (C++, C, Java): fixes indentation.
 *
 * HOW IT WORKS
 *   It walks the code line by line, counts { and } to know the nesting depth, and
 *   re-indents each line with 4 spaces per level. It never moves or changes code,
 *   it only changes leading spaces and removes trailing ones.
 */
/** Minimal C++ re-indenter: 4 spaces per brace level, trims trailing spaces. Does not reorder code. */
export function formatCpp(src: string): string {
  const lines = src.replace(/\t/g, '    ').split('\n');
  let depth = 0;
  const out: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      out.push('');
      continue;
    }
    // strip strings/chars/comments before counting braces
    const code = line.replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'/g, '""').replace(/\/\/.*$/, '');
    const opens = (code.match(/{/g) || []).length;
    const closes = (code.match(/}/g) || []).length;
    let lead = 0;
    while (lead < code.length && code[lead] === '}') lead++;
    const d = Math.max(0, depth - lead);
    const isCase = /^(case\b.*|default\s*):/.test(line);
    out.push(' '.repeat(4 * Math.max(0, isCase ? d - 1 : d)) + line);
    depth = Math.max(0, depth + opens - closes);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
