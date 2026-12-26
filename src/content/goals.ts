// Baseline goals: each man picks one. Hitting it (and keeping the miss rules) brings his $100 home.
export type GoalType = 'weight' | 'pushups' | 'mile';

export interface GoalDef {
  type: GoalType;
  title: string;
  short: string;
  test: string;
  /** Smallest target allowed, in the goal's unit (lb, push-ups, seconds). */
  floor: number;
  suggested: number;
  baselineLabel: string;
  targetLabel: string;
}

export const GOALS: GoalDef[] = [
  { type: 'weight', title: 'Lose weight', short: 'Weight', test: 'Weigh-in', floor: 6, suggested: 8,
    baselineLabel: 'Day 0 weight (lbs)', targetLabel: 'Pounds to lose' },
  { type: 'pushups', title: 'Get stronger', short: 'Push-ups', test: 'Max push-ups in one set', floor: 10, suggested: 15,
    baselineLabel: 'Day 0 max push-ups, one set', targetLabel: 'More push-ups by Day 42' },
  { type: 'mile', title: 'Get fitter', short: 'Mile', test: 'Time a mile, run or walk', floor: 60, suggested: 90,
    baselineLabel: 'Day 0 mile time (m:ss)', targetLabel: 'Seconds faster by Day 42' },
];

export const goalDef = (t: GoalType) => GOALS.find((g) => g.type === t)!;

/** Sunday test days and the final. Week 6 is Day 42. */
export const TEST_DAYS = [7, 14, 21, 28, 35, 42];
export const testWeekFor = (day: number): number | null =>
  day >= 42 ? 6 : day >= 7 && day <= 35 && day % 7 === 0 ? day / 7 : null;

export function mmss(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "9:45" or "9.45" or "585" → seconds. */
export function parseMile(text: string): number | null {
  const t = text.trim();
  const m = t.match(/^(\d{1,2})[:.](\d{2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** His target in words: "Lose 8 lb", "+15 push-ups", "1:30 off his mile". */
export function targetText(t: GoalType, target: number): string {
  if (t === 'weight') return `Lose ${target} lb`;
  if (t === 'pushups') return `+${target} push-ups`;
  return `${mmss(target)} off the mile`;
}

/** Progress in words. Weight shows only as pounds lost. */
export function gainText(t: GoalType, gain: number): string {
  if (t === 'weight') return gain >= 0 ? `−${fmt(gain)} lb` : `+${fmt(-gain)} lb`;
  if (t === 'pushups') return gain >= 0 ? `+${gain} push-ups` : `${gain} push-ups`;
  return gain >= 0 ? `${mmss(gain)} faster` : `${mmss(-gain)} slower`;
}

/** A raw result: "212 lb", "40 push-ups", "8:45". */
export function valueText(t: GoalType, v: number): string {
  if (t === 'weight') return `${fmt(v)} lb`;
  if (t === 'pushups') return `${v} push-ups`;
  return mmss(v);
}

export function gainOf(t: GoalType, baseline: number, value: number): number {
  return t === 'pushups' ? value - baseline : baseline - value;
}

/** Short form for a week chip: "−3 lb", "+4", "−0:35". */
export function chipText(t: GoalType, gain: number): string {
  if (t === 'weight') return gain >= 0 ? `−${fmt(gain)} lb` : `+${fmt(-gain)} lb`;
  if (t === 'pushups') return gain >= 0 ? `+${gain}` : `${gain}`;
  return gain >= 0 ? `−${mmss(gain)}` : `+${mmss(-gain)}`;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
