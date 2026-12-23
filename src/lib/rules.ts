// The 42 rules engine. Pure functions, no I/O.
// The server (supabase/migrations) applies the same rules; tests in both places
// cover the acceptance criteria so the two can't silently drift.

import {
  CHALLENGE_DAYS,
  HIT_CUTOFF_HOUR,
  MISSES_ALLOWED,
  HITS_TO_KEEP_100,
  PHASES,
  REPS_PER_SET,
  WEEKS,
  type FuelKey,
  type RepKey,
  type Reading,
  type Week,
} from '../content/program';

export type ISODate = string; // 'YYYY-MM-DD' in the challenge's time zone

export interface Checkin {
  userId: string;
  date: ISODate;
  day: number;
  squad: string | null;
  reps: Partial<Record<RepKey, boolean>>;
  fuel: Partial<Record<FuelKey, boolean>>;
  word: boolean;
  feel?: string | null;
  note?: string | null;
  repsAt: number | null; // epoch ms when all required reps were first complete
  postedAt: number;
}

// ---------- dates and time zones ----------

const dateFmtCache = new Map<string, Intl.DateTimeFormat>();
function partsIn(tz: string, epochMs: number) {
  let fmt = dateFmtCache.get(tz);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    dateFmtCache.set(tz, fmt);
  }
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(new Date(epochMs))) p[part.type] = part.value;
  return p;
}

/** Local calendar date for an instant, in the challenge's time zone. */
export function localDate(epochMs: number, tz: string): ISODate {
  const p = partsIn(tz, epochMs);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutes after local midnight for an instant. */
export function localMinutes(epochMs: number, tz: string): number {
  const p = partsIn(tz, epochMs);
  return Number(p.hour) * 60 + Number(p.minute);
}

function dateToUtcDays(d: ISODate): number {
  const [y, m, day] = d.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, day) / 86_400_000);
}

export function addDays(d: ISODate, n: number): ISODate {
  const ms = (dateToUtcDays(d) + n) * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Day number for a date. Day 1 is the start date. Can be <= 0 or > 42. */
export function dayNumber(date: ISODate, startDate: ISODate): number {
  return dateToUtcDays(date) - dateToUtcDays(startDate) + 1;
}

export function dateForDay(day: number, startDate: ISODate): ISODate {
  return addDays(startDate, day - 1);
}

export type ChallengePhase =
  | { kind: 'unset' }
  | { kind: 'before'; daysUntil: number }
  | { kind: 'active'; day: number }
  | { kind: 'done' };

export function challengePhase(today: ISODate, startDate: ISODate | null): ChallengePhase {
  if (!startDate) return { kind: 'unset' };
  const day = dayNumber(today, startDate);
  if (day < 1) return { kind: 'before', daysUntil: 1 - day };
  if (day > CHALLENGE_DAYS) return { kind: 'done' };
  return { kind: 'active', day };
}

// ---------- program by day ----------

function clampDay(day: number) {
  return Math.min(Math.max(day, 1), CHALLENGE_DAYS);
}

export function requiredReps(day: number): RepKey[] {
  const d = clampDay(day);
  return PHASES.filter((p) => p.firstDay <= d).map((p) => p.rep.key);
}

export function activeFuel(day: number): FuelKey[] {
  const d = clampDay(day);
  return PHASES.filter((p) => p.firstDay <= d).map((p) => p.fuel.key);
}

export function dailyRepTotal(day: number): number {
  return requiredReps(day).length * REPS_PER_SET;
}

export function weekFor(day: number): Week {
  return WEEKS[Math.floor((clampDay(day) - 1) / 7)];
}

export function readingFor(day: number): Reading {
  const d = clampDay(day);
  return weekFor(d).readings[(d - 1) % 7];
}

/** 1..6 for the header's week progress bar. */
export function weekNumber(day: number): number {
  return Math.floor((clampDay(day) - 1) / 7) + 1;
}

// ---------- the hit rule ----------

export function repsComplete(reps: Checkin['reps'], day: number): boolean {
  return requiredReps(day).every((k) => reps[k] === true);
}

/**
 * repsAt after an edit: keep the first completion time while reps stay
 * complete; clear it if any required set is unchecked.
 */
export function nextRepsAt(prevRepsAt: number | null, reps: Checkin['reps'], day: number, now: number): number | null {
  if (!repsComplete(reps, day)) return null;
  return prevRepsAt ?? now;
}

/** A day counts when all required reps were first completed on that date, before 9 pm local. */
export function isHit(c: Pick<Checkin, 'date' | 'day' | 'reps' | 'repsAt'>, tz: string): boolean {
  if (c.repsAt == null) return false;
  if (!repsComplete(c.reps, c.day)) return false;
  if (localDate(c.repsAt, tz) !== c.date) return false;
  return localMinutes(c.repsAt, tz) < HIT_CUTOFF_HOUR * 60;
}

// ---------- per-man stats ----------

export interface ManStats {
  hits: number;
  misses: number;
  missesLeft: number;
  streak: number;
  totalReps: number;
  twoInARow: boolean;
  /** Two or more misses inside one Monday-to-Sunday week. */
  twoInAWeek: boolean;
  /** This week's one allowed miss is already spent. */
  weekMissUsed: boolean;
  /** Reps from days that counted (hit by 9pm). No makeups: a missed day's reps are gone. */
  countedReps: number;
  outOfTheMoney: boolean;
  missedYesterday: boolean;
  hitToday: boolean;
  keptTheStandard: boolean; // 36+ hits, at most one miss a week, never two in a row
  /** Per day 1..42: 'hit' | 'miss' | 'today' | 'ahead' */
  grid: DayCell[];
}

export type DayCell = 'hit' | 'miss' | 'today' | 'today-hit' | 'ahead';

export function computeStats(checkins: Checkin[], startDate: ISODate | null, today: ISODate, tz: string): ManStats {
  const byDay = new Map<number, Checkin>();
  let totalReps = 0;
  for (const c of checkins) {
    byDay.set(c.day, c);
    totalReps += requiredReps(c.day).filter((k) => c.reps[k]).length * REPS_PER_SET;
  }

  const empty: ManStats = {
    hits: 0, misses: 0, missesLeft: MISSES_ALLOWED, streak: 0, totalReps,
    twoInARow: false, twoInAWeek: false, weekMissUsed: false, countedReps: 0, outOfTheMoney: false, missedYesterday: false, hitToday: false,
    keptTheStandard: false, grid: Array.from({ length: CHALLENGE_DAYS }, () => 'ahead' as DayCell),
  };
  if (!startDate) return empty;

  const todayDay = dayNumber(today, startDate);
  const hitOn = (day: number) => {
    const c = byDay.get(day);
    return c ? isHit(c, tz) : false;
  };

  let hits = 0;
  let misses = 0;
  let twoInARow = false;
  let prevMiss = false;
  const grid: DayCell[] = [];

  for (let d = 1; d <= CHALLENGE_DAYS; d++) {
    const hit = hitOn(d);
    if (d < todayDay) {
      // A past day: hit or miss.
      if (hit) {
        hits++;
        prevMiss = false;
        grid.push('hit');
      } else {
        misses++;
        if (prevMiss) twoInARow = true;
        prevMiss = true;
        grid.push('miss');
      }
    } else if (d === todayDay) {
      if (hit) hits++;
      grid.push(hit ? 'today-hit' : 'today');
    } else {
      grid.push('ahead');
    }
  }

  const hitToday = todayDay >= 1 && todayDay <= CHALLENGE_DAYS && hitOn(todayDay);

  // Streak counts back from today, or from yesterday if today isn't hit yet.
  let streak = 0;
  let d = Math.min(hitToday ? todayDay : todayDay - 1, CHALLENGE_DAYS);
  while (d >= 1 && hitOn(d)) {
    streak++;
    d--;
  }

  // One miss per week at most. Weeks run Days 1-7, 8-14, ... (Monday to Sunday).
  const weekOf = (d: number) => Math.floor((d - 1) / 7);
  const weekMisses = new Array(Math.ceil(CHALLENGE_DAYS / 7)).fill(0);
  grid.forEach((cell, i) => { if (cell === 'miss') weekMisses[weekOf(i + 1)]++; });
  const twoInAWeek = weekMisses.some((n) => n > 1);
  const weekMissUsed = todayDay >= 1 && todayDay <= CHALLENGE_DAYS && weekMisses[weekOf(todayDay)] > 0;
  let countedReps = 0;
  for (let day = 1; day <= Math.min(todayDay, CHALLENGE_DAYS); day++) if (hitOn(day)) countedReps += dailyRepTotal(day);

  const outOfTheMoney = twoInARow || twoInAWeek || misses > MISSES_ALLOWED;
  const yesterday = todayDay - 1;
  const missedYesterday = yesterday >= 1 && yesterday <= CHALLENGE_DAYS && todayDay <= CHALLENGE_DAYS && !hitOn(yesterday);

  return {
    hits,
    misses,
    missesLeft: Math.max(0, MISSES_ALLOWED - misses),
    streak,
    totalReps,
    twoInARow,
    twoInAWeek,
    weekMissUsed,
    countedReps,
    outOfTheMoney,
    missedYesterday,
    hitToday,
    keptTheStandard: hits >= HITS_TO_KEEP_100 && !outOfTheMoney,
    grid,
  };
}

// ---------- points and leaderboards ----------

export const POINTS = {
  posted: 1,
  hit: 3,
  fuelRule: 1, // each active fuel rule kept
  word: 1,
  squadBonus: 5, // every man in the squad hits that day (squad score only)
} as const;

/** A man's own points for one check-in. Squad bonus is not included. */
export function checkinPoints(c: Checkin, tz: string): number {
  let pts = POINTS.posted;
  if (isHit(c, tz)) pts += POINTS.hit;
  pts += activeFuel(c.day).filter((k) => c.fuel[k]).length * POINTS.fuelRule;
  if (c.word) pts += POINTS.word;
  return pts;
}

export interface LeaderRow {
  userId: string;
  points: number;
  hits: number;
  streak: number;
}

/** Individual leaderboard: points, then hits, then streak. */
export function rankIndividuals(rows: LeaderRow[]): LeaderRow[] {
  return [...rows].sort((a, b) => b.points - a.points || b.hits - a.hits || b.streak - a.streak);
}

export interface SquadScoreInput {
  letter: string;
  memberIds: string[]; // current roster
  checkins: Checkin[]; // check-ins posted while in this squad (checkin.squad === letter)
}

/**
 * Squad score = (sum of members' check-in points + 5 for each day every
 * current member hit) / number of current members.
 */
export function squadScore(input: SquadScoreInput, tz: string): { total: number; score: number } {
  const n = input.memberIds.length;
  if (n === 0) return { total: 0, score: 0 };
  let total = 0;
  const hitsByDate = new Map<ISODate, Set<string>>();
  for (const c of input.checkins) {
    total += checkinPoints(c, tz);
    if (isHit(c, tz)) {
      if (!hitsByDate.has(c.date)) hitsByDate.set(c.date, new Set());
      hitsByDate.get(c.date)!.add(c.userId);
    }
  }
  for (const set of hitsByDate.values()) {
    if (input.memberIds.every((id) => set.has(id))) total += POINTS.squadBonus;
  }
  return { total, score: Math.round((total / n) * 10) / 10 };
}
