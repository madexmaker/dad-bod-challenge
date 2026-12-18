import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css|html)$/.test(p) ? [p] : [];
  });
}

// Built from code points so this file doesn't trip its own check.
const DASHES = new RegExp(`[${String.fromCharCode(0x2013)}${String.fromCharCode(0x2014)}]`);

describe('copy rules', () => {
  it('no em dashes or en dashes anywhere in the app', () => {
    const offenders = [...files('src'), ...files('supabase/functions'), 'public/push-sw.js', 'index.html']
      .filter((f) => DASHES.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });
});
