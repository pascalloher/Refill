import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const TEXT = /\.(ts|tsx|js|mjs|cjs|json|css|html|md|rules|yml|yaml|sh|svg|txt|webmanifest)$|^(\.[^/]+|LICENSE)$/;
const files = execFileSync('git', ['ls-files', '-z']).toString().split('\0').filter((f) => f && TEXT.test(f));
const decoder = new TextDecoder('utf-8', { fatal: true });
const problems = [];
for (const file of files) {
  const bytes = readFileSync(file);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) problems.push(`${file}: BOM`);
  try { decoder.decode(bytes); } catch { problems.push(`${file}: kein gültiges UTF-8`); }
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`${files.length} Dateien sind gültiges UTF-8 ohne BOM.`);
