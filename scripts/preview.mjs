// Screen preview with a fake backend: builds nothing, serves dist/ and answers
// every Supabase call with sample data, then screenshots each screen.
// Usage: VITE_SUPABASE_URL=http://mock.supabase.test VITE_SUPABASE_ANON_KEY=x npx vite build
//        node scripts/preview.mjs <outDir>
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, extname } from 'node:path';

const out = process.argv[2] ?? 'preview';
mkdirSync(out, { recursive: true });
const DIST = new URL('../dist/', import.meta.url).pathname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  let p = join(DIST, decodeURIComponent(req.url.split('?')[0]));
  if (!existsSync(p) || p.endsWith('/')) p = join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': types[extname(p)] ?? 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(4173);

const ME = '00000000-0000-0000-0000-000000000011';
const id = (n) => `00000000-0000-0000-0000-0000000000${n}`;
const START = '2027-01-04';
const TODAY = '2027-01-15'; // Day 12
const hst = (date, h, m = 0) => new Date(Date.parse(`${date}T00:00:00Z`) + (h + 10) * 3600e3 + m * 60e3).toISOString();
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);

// My check-ins: hit days 1 to 11 except Day 6 (missed) and Day 11 (missed yesterday).
const myCheckins = [];
for (let day = 1; day <= 11; day++) {
  if (day === 6 || day === 11) continue;
  const date = addDays(START, day - 1);
  myCheckins.push({ user_id: ME, date, day, squad: 'A', reps: { push: true }, fuel: { water: day % 3 !== 0 }, word: day % 2 === 0,
    feel: 'Steady', note: null, reps_at: hst(date, 7), counts: true, posted_at: hst(date, 7), updated_at: hst(date, 7) });
}

const squad = [
  { user_id: ME, name: 'Mario', church: 'Grace Church', goal: 'Run a 5K with my son', is_captain: true, hits: 9, streak: 0, hit_today: false, out_of_the_money: false, misses: 2, total_reps: 225 },
  { user_id: id(12), name: 'TJ', church: 'Grace Church', goal: '50 push-ups straight', is_captain: false, hits: 11, streak: 11, hit_today: true, out_of_the_money: false, misses: 0, total_reps: 300 },
  { user_id: id(13), name: 'Kekoa', church: 'New Hope', goal: null, is_captain: false, hits: 8, streak: 3, hit_today: true, out_of_the_money: false, misses: 3, total_reps: 200 },
  { user_id: id(14), name: 'Dave', church: 'New Hope', goal: 'Lose the soda', is_captain: false, hits: 6, streak: 0, hit_today: false, out_of_the_money: true, misses: 5, total_reps: 150 },
];
const feed = [
  { user_id: id(12), name: 'TJ', date: TODAY, day: 12, reps: { push: true }, fuel: { water: true }, word: true, feel: 'Locked in', note: 'Did mine at 5am with the kids watching. They counted for me.', counts: true, posted_at: hst(TODAY, 5, 20), updated_at: hst(TODAY, 5, 20) },
  { user_id: id(13), name: 'Kekoa', date: TODAY, day: 12, reps: { push: true }, fuel: { water: false }, word: false, feel: 'Tired', note: null, counts: true, posted_at: hst(TODAY, 6), updated_at: hst(TODAY, 6) },
  { user_id: ME, name: 'Mario', date: addDays(TODAY, -2), day: 10, reps: { push: true }, fuel: { water: true }, word: true, feel: 'Steady', note: null, counts: true, posted_at: hst(addDays(TODAY, -2), 7), updated_at: hst(addDays(TODAY, -2), 7) },
];
const comments = [
  { id: 'c1', squad: 'A', to_user: id(12), date: TODAY, by_user: id(13), text: 'Iron sharpens iron. Respect.', at: hst(TODAY, 6, 10) },
  { id: 'c2', squad: 'A', to_user: id(12), date: TODAY, by_user: ME, text: 'Making the rest of us look bad.', at: hst(TODAY, 7) },
];

const rpc = {
  my_context: [{ start_date: START, time_zone: 'Pacific/Honolulu', today: TODAY, is_member: true, is_admin: true, is_owner: true,
    squad: 'A', squad_name: 'Iron Men', squad_emoji: '💪', squad_men: 4, is_captain: true }],
  squad_board: squad,
  squad_feed: feed,
  leaderboard_individuals: [
    { rank: 1, user_id: id(12), name: 'TJ', church: 'Grace Church', squad: 'A', points: 61, hits: 11, streak: 11 },
    { rank: 2, user_id: id(21), name: 'Keoni', church: 'Kaimuki Christian', squad: 'B', points: 55, hits: 10, streak: 6 },
    { rank: 3, user_id: ME, name: 'Mario', church: 'Grace Church', squad: 'A', points: 47, hits: 9, streak: 0 },
    { rank: 4, user_id: id(13), name: 'Kekoa', church: 'New Hope', squad: 'A', points: 40, hits: 8, streak: 3 },
    { rank: 5, user_id: id(22), name: 'Sam', church: 'Kaimuki Christian', squad: 'B', points: 33, hits: 7, streak: 1 },
    { rank: 6, user_id: id(14), name: 'Dave', church: 'New Hope', squad: 'A', points: 26, hits: 6, streak: 0 },
  ],
  leaderboard_squads: [
    { rank: 1, letter: 'B', name: 'Sons of Thunder', emoji: '🦁', men: 3, total: 168, score: 56 },
    { rank: 2, letter: 'A', name: 'Iron Men', emoji: '💪', men: 4, total: 184, score: 46 },
    { rank: 3, letter: 'C', name: null, emoji: null, men: 2, total: 60, score: 30 },
  ],
  taken_emojis: [{ letter: 'A', emoji: '💪' }, { letter: 'B', emoji: '🦁' }],
  admin_roster: [
    { user_id: id(31), name: 'Ben', church: 'First Assembly', goal: null, squad: null, is_captain: false, is_admin: false, email: 'ben@example.com', age: 44, weight: 238, body_fat: null, hits: 4, misses: 1, streak: 4, points: 20, out_of_the_money: false },
    ...squad.map((m, i) => ({ user_id: m.user_id, name: m.name, church: m.church, goal: m.goal, squad: 'A', is_captain: m.is_captain, is_admin: i < 2,
      email: `${m.name.toLowerCase()}@example.com`, age: 38 + i, weight: 210 + i * 12, body_fat: i % 2 ? 24 : null, hits: m.hits, misses: m.misses, streak: m.streak, points: 40 + i, out_of_the_money: m.out_of_the_money })),
  ],
  list_admins: [
    { user_id: ME, email: 'owner@example.com', is_owner: true, pending: false },
    { user_id: null, email: 'tj@example.com', is_owner: false, pending: true },
  ],
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.addInitScript(([me]) => {
  const user = { id: me, email: 'owner@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-12-01T00:00:00Z' };
  localStorage.setItem('sb-mock-auth-token', JSON.stringify({
    access_token: 'x', refresh_token: 'y', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.parse('2027-01-15T20:00:00Z') / 1000) + 86400, user,
  }));
  // Pretend it's 10am in Honolulu on Day 12.
  const fixed = Date.parse('2027-01-15T20:00:00Z');
  const RealDate = Date;
  globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [fixed])); } static now() { return fixed; } };
}, [ME]);

const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
await ctx.route('http://mock.supabase.test/**', async (route) => {
  const url = new URL(route.request().url());
  const path = url.pathname;
  const single = (route.request().headers().accept ?? '').includes('vnd.pgrst.object');
  if (path === '/auth/v1/token') return json(route, { access_token: 'x', refresh_token: 'y', token_type: 'bearer', expires_in: 86400,
    expires_at: Math.floor(Date.parse('2027-01-15T20:00:00Z') / 1000) + 86400,
    user: { id: ME, email: 'owner@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } });
  if (path === '/auth/v1/user') return json(route, { id: ME, email: 'owner@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} });
  if (path.startsWith('/rest/v1/rpc/')) {
    const fn = path.split('/').pop();
    return json(route, rpc[fn] ?? null);
  }
  if (path === '/rest/v1/members') return json(route, single ? { user_id: ME, name: 'Mario', church: 'Grace Church', goal: 'Run a 5K with my son', squad: 'A' } : []);
  if (path === '/rest/v1/checkins') return json(route, myCheckins);
  if (path === '/rest/v1/comments') return json(route, comments);
  if (path === '/rest/v1/squads') return json(route, [
    { letter: 'A', name: 'Iron Men', emoji: '💪', captain: ME },
  ]);
  if (path === '/rest/v1/notification_prefs') return json(route, single ? { muted: ['phase'] } : [{ muted: ['phase'] }]);
  return json(route, []);
});

const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !m.text().includes('WebSocket') && errors.push(m.text()));

async function shot(name) {
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png`, fullPage: true });
}
await page.goto('http://localhost:4173/');
try {
  await page.getByRole('heading', { name: 'Day 12' }).waitFor({ timeout: 10000 });
} catch (e) {
  await page.screenshot({ path: `${out}/0-failed.png`, fullPage: true });
  console.log('Stuck. Page text:', (await page.innerText('body')).slice(0, 500), '\nErrors:', errors.join('\n'));
  throw e;
}
await page.getByText('25 push-ups').click();
await shot('1-today');
await page.getByRole('button', { name: 'Squad' }).click();
await page.getByText('Standings').waitFor();
await shot('2-squad');
await page.getByRole('tab', { name: 'Men' }).click();
await page.getByText('The Men').waitFor();
await shot('3-leaderboard-men');
await page.getByRole('tab', { name: 'Squads' }).click();
await page.getByText('The Squads').waitFor();
await shot('4-leaderboard-squads');
await page.getByRole('tab', { name: 'My squad' }).click();
await page.getByLabel('Pick squad emoji').click();
await page.getByText('Pick your emoji').waitFor();
await page.screenshot({ path: `${out}/5-emoji-picker.png` });
await page.getByRole('button', { name: 'Close' }).click();
await page.getByRole('button', { name: 'Me' }).click();
await page.getByRole('heading', { name: '42 days' }).waitFor();
await shot('6-me');
await page.getByRole('button', { name: 'Settings' }).click();
await page.getByRole('heading', { name: 'Notifications' }).waitFor();
await shot('7-settings');
await page.getByRole('button', { name: 'Captain' }).click();
await page.getByText('Not hit yet today').waitFor();
await shot('8-captain');
await page.getByRole('button', { name: 'Admin' }).click();
await page.getByRole('heading', { name: /All men/ }).waitFor();
await shot('9-admin');

console.log(errors.length ? `Page errors:\n${errors.join('\n')}` : 'No page errors.');
await browser.close();
server.close();
