// Delivery logic for the notify function. No Deno or network code here, so it runs
// under the app's unit tests too. index.ts supplies the real push, email and database.

export interface Recap {
  name: string;
  week: number;
  hits: number;
  misses: number;
  streak: number;
  totalReps: number;
  outOfTheMoney: boolean;
  squad: string | null;
  squadRank: number | null;
  squadCount: number | null;
}

/** One row from claim_notifications(). */
export interface Outgoing {
  user_id: string;
  kind: string;
  title: string;
  body: string;
  url: string;
  email: string | null;
  recap: Recap | null;
}

export interface PushSub {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type PushResult = 'ok' | 'gone' | 'error';

export interface Deps {
  subsFor(userId: string): Promise<PushSub[]>;
  sendPush(sub: PushSub, payload: string): Promise<PushResult>;
  removeSub(id: string): Promise<void>;
  sendEmail(email: Email): Promise<boolean>;
}

export interface Summary {
  push: number;
  email: number;
  failed: number;
  removedSubs: number;
}

// Email-only kinds never go by push.
const EMAIL_ONLY = new Set(['recap']);

export function pushPayload(n: Outgoing): string {
  return JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: `${n.kind}` });
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(heading: string, lines: string[], appUrl: string): string {
  return `<!doctype html><html><body style="margin:0;background:#F2F2F2;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;color:#1D1D1D">
<div style="max-width:520px;margin:0 auto;padding:24px 16px">
<div style="background:#1D1D1D;color:#F2F2F2;border-bottom:4px solid #AF9719;padding:16px 20px;border-radius:12px 12px 0 0">
<div style="font-size:28px;font-weight:800">THE 42</div><div style="font-size:13px;opacity:.8">Dad bod to father figure</div></div>
<div style="background:#FFFFFF;padding:20px;border-radius:0 0 12px 12px">
<h1 style="font-size:22px;margin:0 0 12px">${esc(heading)}</h1>
${lines.map((l) => `<p style="font-size:16px;line-height:1.5;margin:0 0 10px">${esc(l)}</p>`).join('\n')}
<p style="margin:20px 0 0"><a href="${esc(appUrl)}" style="display:inline-block;background:#AF9719;color:#1D1D1D;font-weight:800;text-decoration:none;padding:12px 20px;border-radius:10px">Open The 42</a></p>
</div>
<p style="font-size:12px;color:#5F5F5F;margin:14px 4px">Mute these in The 42, under Me, then Settings.</p>
</div></body></html>`;
}

export function recapLines(r: Recap): string[] {
  const lines = [
    `${r.hits} of 36 days hit. ${Math.max(0, 6 - r.misses)} misses left to spend.`,
    `Streak: ${r.streak} ${r.streak === 1 ? 'day' : 'days'}. Reps so far: ${r.totalReps.toLocaleString('en-US')}.`,
  ];
  if (r.squad && r.squadRank && r.squadCount) {
    lines.push(`${r.squad} is ${ordinal(r.squadRank)} of ${r.squadCount} ${r.squadCount === 1 ? 'squad' : 'squads'}.`);
  }
  if (r.outOfTheMoney) lines.push('You\'re out of the money, but not out of the 42. Keep posting.');
  else if (r.hits >= 36) lines.push('You\'ve hit 36. Your $100 is coming home. Finish strong.');
  else lines.push('On track. Keep showing up.');
  return lines;
}

export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${s}`;
}

export function emailFor(n: Outgoing, appUrl: string): Email | null {
  if (!n.email) return null;
  if (n.kind === 'recap' && n.recap) {
    const week = Math.min(6, Math.max(1, n.recap.week));
    const heading = `Week ${week} is in the books, ${n.recap.name}.`;
    const lines = recapLines(n.recap);
    return { to: n.email, subject: `Your week in The 42: ${n.recap.hits} of 36`, html: layout(heading, lines, appUrl), text: [heading, ...lines, appUrl].join('\n\n') };
  }
  const link = new URL(n.url || '/', appUrl).toString();
  return { to: n.email, subject: n.title, html: layout(n.title, [n.body], link), text: [n.title, n.body, link].join('\n\n') };
}

/** Push first. If no device takes it, fall back to email. */
export async function deliver(items: Outgoing[], deps: Deps, appUrl: string): Promise<Summary> {
  const out: Summary = { push: 0, email: 0, failed: 0, removedSubs: 0 };
  const subsCache = new Map<string, PushSub[]>();
  for (const n of items) {
    let pushed = false;
    if (!EMAIL_ONLY.has(n.kind)) {
      if (!subsCache.has(n.user_id)) subsCache.set(n.user_id, await deps.subsFor(n.user_id));
      const live: PushSub[] = [];
      for (const sub of subsCache.get(n.user_id)!) {
        const res = await deps.sendPush(sub, pushPayload(n));
        if (res === 'ok') pushed = true;
        if (res === 'gone') { await deps.removeSub(sub.id); out.removedSubs++; } else live.push(sub);
      }
      subsCache.set(n.user_id, live);
    }
    if (pushed) { out.push++; continue; }
    const mail = emailFor(n, appUrl);
    if (mail && (await deps.sendEmail(mail))) out.email++;
    else out.failed++;
  }
  return out;
}
