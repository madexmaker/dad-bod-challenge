// All server calls live here. Screens never talk to Supabase directly.
import type { GoalType } from '../content/goals';
import { createClient, type RealtimeChannel } from '@supabase/supabase-js';
import type { Checkin } from './rules';
import { isIos } from './install';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && anonKey);
export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'missing-key', {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** Turn a server error into a short message for the screen. */
export function messageOf(err: unknown): string {
  if (!err) return '';
  const m = (err as { message?: string }).message ?? String(err);
  return m.replace(/^.*?ERROR:\s*/, '');
}

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(messageOf(error));
  return data as T;
}

// ---------------------------------------------------------------- auth

export async function sendCode(email: string) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw new Error(messageOf(error));
}

export async function verifyCode(email: string, token: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw new Error(messageOf(error));
}

/** Is Google sign-in turned on in Supabase? The button shows only when it is. */
let googleOn: Promise<boolean> | null = null;
export function googleEnabled(): Promise<boolean> {
  googleOn ??= !url || !anonKey ? Promise.resolve(false) : fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => !!j?.external?.google)
    .catch(() => false);
  return googleOn;
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error(messageOf(error));
}

/** Copy his Google photo onto his member row (the server reads it from his sign-in record). */
export async function syncGooglePhoto(): Promise<string | null> {
  const { data, error } = await supabase.rpc('sync_google_photo');
  if (error) return null;
  return (data as string | null) ?? null;
}

export async function signOut() {
  await supabase.auth.signOut();
}

export async function currentUser() {
  const { data } = await supabase.auth.getUser();
  return data.user;
}

// ---------------------------------------------------------------- context

export interface Context {
  startDate: string | null;
  timeZone: string;
  today: string;
  isMember: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  squad: string | null;
  squadName: string | null;
  squadEmoji: string | null;
  squadMen: number;
  isCaptain: boolean;
}

export async function loadContext(): Promise<Context> {
  const rows = await rpc<Record<string, unknown>[]>('my_context');
  const r = rows[0];
  return {
    startDate: (r.start_date as string) ?? null,
    timeZone: r.time_zone as string,
    today: r.today as string,
    isMember: Boolean(r.is_member),
    isAdmin: Boolean(r.is_admin),
    isOwner: Boolean(r.is_owner),
    squad: (r.squad as string) ?? null,
    squadName: (r.squad_name as string) ?? null,
    squadEmoji: (r.squad_emoji as string) ?? null,
    squadMen: Number(r.squad_men ?? 0),
    isCaptain: Boolean(r.is_captain),
  };
}

// ---------------------------------------------------------------- join and profile

export interface JoinFields {
  name: string;
  email: string;
  church: string;
  age: number;
  weight: number;
  bodyFat: number | null;
  goal: string;
}

export function join(f: JoinFields) {
  return rpc<void>('join_challenge', {
    p_name: f.name, p_email: f.email, p_church: f.church, p_age: f.age,
    p_weight: f.weight, p_body_fat: f.bodyFat, p_goal: f.goal,
  });
}

export interface Profile {
  userId: string;
  name: string;
  church: string;
  goal: string | null;
  squad: string | null;
  photoV: number | null;
  googlePhoto: string | null;
  goalType: GoalType | null;
  goalTarget: number | null;
}

export async function myProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase.from('members').select('*').eq('user_id', userId).single();
  if (error) throw new Error(messageOf(error));
  return { userId: data.user_id, name: data.name, church: data.church, goal: data.goal, squad: data.squad, photoV: data.photo_v ?? null, googlePhoto: data.google_photo ?? null,
    goalType: data.goal_type ?? null, goalTarget: data.goal_target == null ? null : Number(data.goal_target) };
}

export async function updateGoal(userId: string, goal: string) {
  const { error } = await supabase.from('members').update({ goal: goal.trim() || null }).eq('user_id', userId);
  if (error) throw new Error(messageOf(error));
}

// ---------------------------------------------------------------- check-ins

interface CheckinRow {
  user_id: string;
  date: string;
  day: number;
  squad: string | null;
  reps: Record<string, boolean>;
  fuel: Record<string, boolean> | null;
  word: boolean | null;
  feel: string | null;
  note: string | null;
  reps_at?: string | null;
  counts: boolean;
  posted_at: string;
  updated_at?: string;
}

export interface StoredCheckin extends Checkin {
  counts: boolean;
}

function toCheckin(r: CheckinRow): StoredCheckin {
  return {
    userId: r.user_id,
    date: r.date,
    day: r.day,
    squad: r.squad,
    reps: r.reps ?? {},
    fuel: r.fuel ?? {},
    word: Boolean(r.word),
    feel: r.feel,
    note: r.note,
    repsAt: r.reps_at ? Date.parse(r.reps_at) : null,
    postedAt: Date.parse(r.posted_at),
    counts: r.counts,
  };
}

export async function myCheckins(userId: string): Promise<StoredCheckin[]> {
  const { data, error } = await supabase.from('checkins').select('*').eq('user_id', userId).order('day');
  if (error) throw new Error(messageOf(error));
  return (data as CheckinRow[]).map(toCheckin);
}

export interface CheckinInput {
  reps: Record<string, boolean>;
  fuel: Record<string, boolean>;
  word: boolean;
  feel: string;
  note: string;
}

export async function postCheckin(c: CheckinInput): Promise<StoredCheckin> {
  const row = await rpc<CheckinRow>('post_checkin', {
    p_reps: c.reps, p_fuel: c.fuel, p_word: c.word, p_feel: c.feel, p_note: c.note,
  });
  return toCheckin(row);
}

// ---------------------------------------------------------------- squad

export interface FeedItem {
  userId: string;
  name: string;
  date: string;
  day: number;
  reps: Record<string, boolean>;
  fuel: Record<string, boolean> | null; // null when hidden from the viewer
  word: boolean | null;
  feel: string | null;
  note: string | null;
  counts: boolean;
  updatedAt: number;
}

export async function squadFeed(letter: string): Promise<FeedItem[]> {
  const rows = await rpc<(CheckinRow & { name: string })[]>('squad_feed', { p_letter: letter, p_limit: 40 });
  return rows.map((r) => ({
    userId: r.user_id, name: r.name, date: r.date, day: r.day, reps: r.reps ?? {},
    fuel: r.fuel, word: r.word, feel: r.feel, note: r.note, counts: r.counts,
    updatedAt: Date.parse(r.updated_at ?? r.posted_at),
  }));
}

export interface BoardRow {
  userId: string;
  name: string;
  church: string;
  goal: string | null;
  isCaptain: boolean;
  hits: number;
  streak: number;
  hitToday: boolean;
  outOfTheMoney: boolean;
  misses: number | null; // Captain, admins and self only
  totalReps: number | null;
}

export async function squadBoard(letter: string): Promise<BoardRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('squad_board', { p_letter: letter });
  return rows.map((r) => ({
    userId: r.user_id as string, name: r.name as string, church: r.church as string,
    goal: (r.goal as string) ?? null, isCaptain: Boolean(r.is_captain),
    hits: Number(r.hits), streak: Number(r.streak), hitToday: Boolean(r.hit_today),
    outOfTheMoney: Boolean(r.out_of_the_money),
    misses: r.misses == null ? null : Number(r.misses),
    totalReps: r.total_reps == null ? null : Number(r.total_reps),
  }));
}

export interface Comment {
  id: string;
  toUser: string;
  date: string;
  byUser: string;
  text: string;
  at: number;
}

export async function squadComments(letter: string): Promise<Comment[]> {
  const { data, error } = await supabase.from('comments').select('*').eq('squad', letter).order('at');
  if (error) throw new Error(messageOf(error));
  return data.map((c) => ({ id: c.id, toUser: c.to_user, date: c.date, byUser: c.by_user, text: c.text, at: Date.parse(c.at) }));
}

export async function addComment(toUser: string, date: string, byUser: string, text: string) {
  const { error } = await supabase.from('comments').insert({ to_user: toUser, date, by_user: byUser, text: text.trim(), squad: '' });
  if (error) throw new Error(messageOf(error));
}

export async function deleteComment(id: string) {
  const { error } = await supabase.from('comments').delete().eq('id', id);
  if (error) throw new Error(messageOf(error));
}

/** Live updates for a squad's feed and comments. Returns an unsubscribe function. */
export function watchSquad(letter: string, onChange: () => void): () => void {
  const ch: RealtimeChannel = supabase
    .channel(`squad-${letter}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: `squad=eq.${letter}` }, onChange)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'checkins', filter: `squad=eq.${letter}` }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(ch);
  };
}

export const setSquadName = (name: string) => rpc<void>('set_squad_name', { p_name: name });
export const setSquadEmoji = (emoji: string | null) => rpc<void>('set_squad_emoji', { p_emoji: emoji });

export async function takenEmojis(): Promise<Map<string, string>> {
  const rows = await rpc<{ letter: string; emoji: string }[]>('taken_emojis');
  return new Map(rows.map((r) => [r.emoji, r.letter]));
}

// ---------------------------------------------------------------- leaderboards

export interface IndividualRow {
  rank: number;
  userId: string;
  name: string;
  church: string;
  squad: string | null;
  points: number;
  hits: number;
  streak: number;
}

export async function leaderboardIndividuals(): Promise<IndividualRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('leaderboard_individuals');
  return rows.map((r) => ({
    rank: Number(r.rank), userId: r.user_id as string, name: r.name as string, church: r.church as string,
    squad: (r.squad as string) ?? null, points: Number(r.points), hits: Number(r.hits), streak: Number(r.streak),
  }));
}

export interface SquadRow {
  rank: number;
  letter: string;
  name: string | null;
  emoji: string | null;
  men: number;
  total: number;
  score: number;
}

export async function leaderboardSquads(): Promise<SquadRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('leaderboard_squads');
  return rows.map((r) => ({
    rank: Number(r.rank), letter: r.letter as string, name: (r.name as string) ?? null,
    emoji: (r.emoji as string) ?? null, men: Number(r.men), total: Number(r.total), score: Number(r.score),
  }));
}

// ---------------------------------------------------------------- settings

export async function getMuted(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from('notification_prefs').select('muted').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(messageOf(error));
  return data?.muted ?? [];
}

export async function setMuted(userId: string, muted: string[]) {
  const { error } = await supabase
    .from('notification_prefs')
    .upsert({ user_id: userId, muted, updated_at: new Date().toISOString() });
  if (error) throw new Error(messageOf(error));
}

// ---------------------------------------------------------------- push

// The public push key. The notify function creates it on its first run; the app asks for it.
let vapidKey: string | null | undefined;
async function pushKey(): Promise<string | null> {
  if (vapidKey) return vapidKey;
  const { data } = await supabase.rpc('push_public_key');
  vapidKey = typeof data === 'string' && data ? data : null;
  return vapidKey;
}

export type PushState = 'unsupported' | 'install-first' | 'blocked' | 'off' | 'on';

function urlB64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** Where this device stands on push. */
export async function pushState(): Promise<PushState> {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return isIos() && !isStandalone() ? 'install-first' : 'unsupported';
  if (!(await pushKey())) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Ask permission, subscribe this device and save it. */
export async function enablePush(userId: string): Promise<PushState> {
  const key = await pushKey();
  if (!key) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(key) }));
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    { user_id: userId, endpoint: sub.endpoint, p256dh: json.keys?.p256dh ?? '', auth: json.keys?.auth ?? '' },
    { onConflict: 'endpoint' },
  );
  if (error) throw new Error(messageOf(error));
  return 'on';
}

/** Stop push on this device. Email still covers the reminders. */
export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  return 'off';
}

// ---------------------------------------------------------------- admin

export interface RosterRow {
  userId: string;
  name: string;
  church: string;
  goal: string | null;
  squad: string | null;
  isCaptain: boolean;
  isAdmin: boolean;
  email: string | null;
  age: number | null;
  weight: number | null;
  bodyFat: number | null;
  hits: number;
  misses: number;
  streak: number;
  points: number;
  outOfTheMoney: boolean;
}

export async function adminRoster(): Promise<RosterRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('admin_roster');
  const num = (v: unknown) => (v == null ? null : Number(v));
  return rows.map((r) => ({
    userId: r.user_id as string, name: r.name as string, church: r.church as string,
    goal: (r.goal as string) ?? null, squad: (r.squad as string) ?? null,
    isCaptain: Boolean(r.is_captain), isAdmin: Boolean(r.is_admin),
    email: (r.email as string) ?? null, age: num(r.age), weight: num(r.weight), bodyFat: num(r.body_fat),
    hits: Number(r.hits), misses: Number(r.misses), streak: Number(r.streak), points: Number(r.points),
    outOfTheMoney: Boolean(r.out_of_the_money),
  }));
}

export const setStartDate = (date: string) => rpc<void>('set_start_date', { p_date: date });
export const assignSquad = (userId: string, letter: string | null) =>
  rpc<string | null>('assign_squad', { p_user: userId, p_letter: letter });
export const setCaptain = (letter: string, userId: string | null) =>
  rpc<void>('set_captain', { p_letter: letter, p_user: userId });

export interface AdminEntry {
  userId: string | null;
  email: string;
  isOwner: boolean;
  pending: boolean;
}

export async function listAdmins(): Promise<AdminEntry[]> {
  const rows = await rpc<Record<string, unknown>[]>('list_admins');
  return rows.map((r) => ({
    userId: (r.user_id as string) ?? null, email: r.email as string,
    isOwner: Boolean(r.is_owner), pending: Boolean(r.pending),
  }));
}

export const addAdmin = (email: string) => rpc<string>('add_admin', { p_email: email });
export const removeAdmin = (email: string) => rpc<void>('remove_admin_by_email', { p_email: email });
export const changeAdmin = (oldEmail: string, newEmail: string) =>
  rpc<string>('change_admin', { p_old_email: oldEmail, p_new_email: newEmail });

export interface SquadInfo { letter: string; name: string | null; emoji: string | null; captain: string | null; color: string | null }

export async function allSquads(): Promise<SquadInfo[]> {
  const { data, error } = await supabase.from('squads').select('letter,name,emoji,captain,color').order('letter');
  if (error) throw new Error(messageOf(error));
  return data;
}

export const setSquadColor = (letter: string, color: string | null) =>
  rpc<void>('set_squad_color', { p_letter: letter, p_color: color });

// Squad colors, loaded once and shared. Admin changes call refreshSquadColors().
let colorCache: Promise<Map<string, string>> | null = null;
const colorListeners = new Set<() => void>();
export function squadColors(): Promise<Map<string, string>> {
  colorCache ??= allSquads()
    .then((rows) => new Map(rows.filter((r) => r.color).map((r) => [r.letter, r.color as string])))
    .catch(() => new Map());
  return colorCache;
}
export function refreshSquadColors() {
  colorCache = null;
  colorListeners.forEach((f) => f());
}
export function onSquadColors(f: () => void): () => void {
  colorListeners.add(f);
  return () => { colorListeners.delete(f); };
}

// ---------------------------------------------------------------- stats

export interface GlobalStats {
  day: number;
  men: number;
  squads: number;
  churches: number;
  hitToday: number;
  inTheMoney: number;
  totalReps: number;
  totalHits: number;
  possibleHits: number;
  hitsBeforeToday: number;
  chapters: number;
  checkins: number;
  topStreak: number | null;
  topStreakName: string | null;
  byDay: { day: number; hit: number }[];
  byChurch: { name: string; men: number; reps: number }[];
}

export async function globalStats(): Promise<GlobalStats> {
  const r = await rpc<Record<string, unknown>>('global_stats');
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    day: n('day'), men: n('men'), squads: n('squads'), churches: n('churches'),
    hitToday: n('hit_today'), inTheMoney: n('in_the_money'), totalReps: n('total_reps'),
    totalHits: n('total_hits'), possibleHits: n('possible_hits'), hitsBeforeToday: n('hits_before_today'),
    chapters: n('chapters'), checkins: n('checkins'),
    topStreak: r.top_streak == null ? null : Number(r.top_streak),
    topStreakName: (r.top_streak_name as string) ?? null,
    byDay: (r.by_day as { day: number; hit: number }[]) ?? [],
    byChurch: (r.by_church as { name: string; men: number; reps: number }[]) ?? [],
  };
}

// ---------------------------------------------------------------- photos

const AVATARS = 'avatars';
const photoPath = (userId: string, v: number) => `${userId}/${v}.jpg`;
export const photoUrl = (userId: string, v: number) => supabase.storage.from(AVATARS).getPublicUrl(photoPath(userId, v)).data.publicUrl;

/** Upload a man's new photo (already a small square JPEG), point his profile at it, then drop the old file. */
export async function uploadPhoto(userId: string, jpeg: Blob, oldV: number | null): Promise<number> {
  const v = Date.now();
  const up = await supabase.storage.from(AVATARS).upload(photoPath(userId, v), jpeg, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (up.error) throw new Error(up.error.message);
  const { error } = await supabase.from('members').update({ photo_v: v }).eq('user_id', userId);
  if (error) throw new Error(messageOf(error));
  if (oldV) await supabase.storage.from(AVATARS).remove([photoPath(userId, oldV)]);
  refreshPhotos();
  return v;
}

/** Remove a photo. A man removes his own; an admin can remove anyone's. */
export async function removePhoto(userId: string, v: number | null): Promise<void> {
  const { error } = await supabase.from('members').update({ photo_v: null }).eq('user_id', userId);
  if (error) throw new Error(messageOf(error));
  if (v) await supabase.storage.from(AVATARS).remove([photoPath(userId, v)]);
  refreshPhotos();
}

// Everyone's photo URLs, loaded once and shared.
let photoCache: Promise<Map<string, string>> | null = null;
const photoListeners = new Set<() => void>();
export function photos(): Promise<Map<string, string>> {
  photoCache ??= (async () => {
    const { data, error } = await supabase.from('members').select('user_id,photo_v,google_photo')
      .or('photo_v.not.is.null,google_photo.not.is.null');
    if (error) return new Map<string, string>();
    return new Map((data as { user_id: string; photo_v: number | null; google_photo: string | null }[])
      .map((r) => [r.user_id, r.photo_v ? photoUrl(r.user_id, r.photo_v) : (r.google_photo as string)]));
  })();
  return photoCache;
}
export function refreshPhotos() {
  photoCache = null;
  photoListeners.forEach((f) => f());
}
export function onPhotos(f: () => void): () => void {
  photoListeners.add(f);
  return () => { photoListeners.delete(f); };
}

// ---------------------------------------------------------------- baseline goals

export const setGoal = (type: GoalType, target: number, baseline: number) =>
  rpc<void>('set_goal', { p_type: type, p_target: target, p_baseline: baseline });
export const logGoalTest = (value: number) => rpc<number>('log_goal_test', { p_value: value });
export const confirmGoalTest = (userId: string) => rpc<void>('confirm_goal_test', { p_user: userId });

export interface GoalTest { week: number; value: number; confirmed: boolean }
export async function myGoalTests(): Promise<GoalTest[]> {
  const rows = await rpc<Record<string, unknown>[]>('my_goal_tests', {});
  return (rows ?? []).map((r) => ({ week: Number(r.week), value: Number(r.value), confirmed: Boolean(r.confirmed) }));
}

export interface SquadGoalRow {
  userId: string; goalType: GoalType; goalTarget: number; week: number;
  /** Null for weight: the squad sees pounds lost only. */
  value: number | null;
  gain: number; confirmed: boolean;
}
export async function squadGoals(letter: string): Promise<SquadGoalRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('squad_goals', { p_letter: letter });
  return (rows ?? []).map((r) => ({
    userId: r.user_id as string, goalType: r.goal_type as GoalType, goalTarget: Number(r.goal_target), week: Number(r.week),
    value: r.value == null ? null : Number(r.value), gain: Number(r.gain), confirmed: Boolean(r.confirmed),
  }));
}

export interface FinalGoalRow {
  userId: string; name: string; squad: string | null; goalType: GoalType; goalTarget: number; gain: number; met: boolean; kept100: boolean;
}
export async function finalGoalBoard(): Promise<FinalGoalRow[]> {
  const rows = await rpc<Record<string, unknown>[]>('final_goal_board', {});
  return (rows ?? []).map((r) => ({
    userId: r.user_id as string, name: r.name as string, squad: (r.squad as string) ?? null, goalType: r.goal_type as GoalType,
    goalTarget: Number(r.goal_target), gain: Number(r.gain), met: Boolean(r.met), kept100: Boolean(r.kept_100),
  }));
}

export interface AdminGoal { userId: string; goalType: GoalType; goalTarget: number; baseline: number | null }
export async function adminGoals(): Promise<Map<string, AdminGoal>> {
  const rows = await rpc<Record<string, unknown>[]>('admin_goals', {});
  return new Map((rows ?? []).map((r) => [r.user_id as string, {
    userId: r.user_id as string, goalType: r.goal_type as GoalType, goalTarget: Number(r.goal_target),
    baseline: r.baseline == null ? null : Number(r.baseline),
  }]));
}
export const adminSetGoal = (userId: string, type: GoalType, target: number, baseline: number) =>
  rpc<void>('admin_set_goal', { p_user: userId, p_type: type, p_target: target, p_baseline: baseline });

// ---------------------------------------------------------------- the $100 (paid by PayPal, marked by admins)

export async function myPayment(): Promise<string | null> {
  return (await rpc<string | null>('my_payment', {})) ?? null;
}
export async function adminPayments(): Promise<Set<string>> {
  const rows = await rpc<Record<string, unknown>[]>('admin_payments', {});
  return new Set((rows ?? []).map((r) => r.user_id as string));
}
export const setPaid = (userId: string, paid: boolean) => rpc<void>('set_paid', { p_user: userId, p_paid: paid });
