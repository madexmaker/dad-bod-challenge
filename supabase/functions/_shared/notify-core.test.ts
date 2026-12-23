import { describe, expect, it } from 'vitest';
import { deliver, emailFor, ordinal, recapLines, type Deps, type Outgoing, type PushSub } from './notify-core';

const APP = 'https://dad-bod-challenge.madexmaker.com';
const n = (over: Partial<Outgoing> = {}): Outgoing => ({
  user_id: 'u1', kind: 'nudge', title: 'Your squad\'s posting. Where are you?', body: 'Reps count until 9pm.',
  url: '/', email: 'man@example.test', recap: null, ...over,
});
const sub = (id: string): PushSub => ({ id, endpoint: `https://push.example/${id}`, p256dh: 'k', auth: 'a' });

function fake(subs: Record<string, PushSub[]>, push: Record<string, 'ok' | 'gone' | 'error'>, emailOk = true) {
  const log = { pushed: [] as string[], removed: [] as string[], emailed: [] as string[] };
  const deps: Deps = {
    subsFor: async (u) => subs[u] ?? [],
    sendPush: async (s) => { log.pushed.push(s.id); return push[s.id] ?? 'ok'; },
    removeSub: async (id) => { log.removed.push(id); },
    sendEmail: async (m) => { log.emailed.push(m.to); return emailOk; },
  };
  return { deps, log };
}

describe('deliver', () => {
  it('pushes to every device and skips email when one takes it', async () => {
    const { deps, log } = fake({ u1: [sub('a'), sub('b')] }, { a: 'error', b: 'ok' });
    const s = await deliver([n()], deps, APP);
    expect(s).toEqual({ push: 1, email: 0, failed: 0, removedSubs: 0 });
    expect(log.pushed).toEqual(['a', 'b']);
    expect(log.emailed).toEqual([]);
  });

  it('falls back to email when push is off', async () => {
    const { deps, log } = fake({}, {});
    const s = await deliver([n()], deps, APP);
    expect(s.email).toBe(1);
    expect(log.emailed).toEqual(['man@example.test']);
  });

  it('drops dead subscriptions, then emails', async () => {
    const { deps, log } = fake({ u1: [sub('a')] }, { a: 'gone' });
    const s = await deliver([n(), n({ kind: 'lastcall' })], deps, APP);
    expect(log.removed).toEqual(['a']);
    expect(log.pushed).toEqual(['a']); // not retried for the second notice
    expect(s).toMatchObject({ email: 2, removedSubs: 1 });
  });

  it('sends the recap by email only', async () => {
    const recap = { name: 'Mario', week: 2, hits: 12, misses: 2, streak: 5, totalReps: 350, outOfTheMoney: false, squad: '🦁 Lions', squadRank: 2, squadCount: 4 };
    const { deps, log } = fake({ u1: [sub('a')] }, {});
    const s = await deliver([n({ kind: 'recap', title: 'Your week in The 42', body: '', recap })], deps, APP);
    expect(log.pushed).toEqual([]);
    expect(s.email).toBe(1);
  });

  it('counts a failure when there is no email and no device', async () => {
    const { deps } = fake({}, {});
    expect((await deliver([n({ email: null })], deps, APP)).failed).toBe(1);
  });
});

describe('emails', () => {
  it('recap reads right', () => {
    const lines = recapLines({ name: 'Mario', week: 2, hits: 12, misses: 2, streak: 1, totalReps: 1050, outOfTheMoney: false, squad: '🦁 Lions', squadRank: 2, squadCount: 4 });
    expect(lines).toEqual([
      '12 of 36 days hit. One miss a week, never two in a row. No makeups.',
      'Streak: 1 day. Reps so far: 1,050.',
      '🦁 Lions is 2nd of 4 squads.',
      'On track. Keep showing up.',
    ]);
  });

  it('recap tells an out man to keep going', () => {
    const lines = recapLines({ name: 'M', week: 3, hits: 10, misses: 8, streak: 0, totalReps: 0, outOfTheMoney: true, squad: null, squadRank: null, squadCount: null });
    expect(lines.at(-1)).toBe('You\'re out of the money, but not out of the 42. Keep posting.');
    expect(lines[0]).toContain('10 of 36 days hit.');
  });

  it('escapes names in HTML and links to the app', () => {
    const m = emailFor(n({ kind: 'comment', title: '<b>Joe</b> commented on your check-in.', url: '/squad' }), APP)!;
    expect(m.html).toContain('&lt;b&gt;Joe&lt;/b&gt;');
    expect(m.html).toContain(`${APP}/squad`);
  });

  it('ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
  });
});
