import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Supabase blocks UPDATE and DELETE without WHERE. Catch them before they ship.
describe('migrations', () => {
  it('every update and delete names its rows', () => {
    const offenders: string[] = [];
    const dir = 'supabase/migrations';
    const latest = new Map<string, string>(); // function name -> body from the newest migration
    for (const f of readdirSync(dir).sort()) {
      const sql = readFileSync(`${dir}/${f}`, 'utf8');
      for (const m of sql.matchAll(/create or replace function public\.(\w+)[\s\S]*?\$\$([\s\S]*?)\$\$/g)) latest.set(m[1], m[2]);
    }
    for (const [fn, body] of latest) {
      for (const stmt of body.split(';')) {
        const s = stmt.replace(/--.*$/gm, '').trim().toLowerCase();
        if (/(^|\s)(update\s+\w+(\s+\w+)?\s+set|delete\s+from)\b/.test(s) && !/\bwhere\b/.test(s)) offenders.push(`${fn}: ${s.slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
