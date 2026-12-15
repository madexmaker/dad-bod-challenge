// Prints the SQL array literal of allowed squad emoji, from src/content/emoji.ts.
// Usage: node scripts/emoji-sql.mjs
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../src/content/emoji.ts', import.meta.url), 'utf8');
const tones = ['\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];
const out = [];
for (const m of src.matchAll(/bases: \[([^\]]+)\], skinTones: (true|false)/g)) {
  const bases = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
  for (const b of bases) { out.push(b); if (m[2] === 'true') for (const t of tones) out.push(b + t); }
}
console.log(`array[${out.map((e) => `'${e}'`).join(',')}]::text[]`);
console.error(`${out.length} emoji`);
