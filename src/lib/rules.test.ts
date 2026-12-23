import { describe, expect, it } from 'vitest';
import {
  activeFuel,
  addDays,
  challengePhase,
  checkinPoints,
  computeStats,
  dateForDay,
  dayNumber,
  isHit,
  localDate,
  nextRepsAt,
  rankIndividuals,
  readingFor,
  requiredReps,
  squadScore,
  type Checkin,
} from './rules';
import { readingUrl } from '../content/program';

const TZ = 'Pacific/Honolulu'; // UTC-10, no DST
const START = '2027-01-04';

/** Epoch ms for a Honolulu wall-clock time. */
function hst(date: string, hh: number, mm = 0): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hh + 10, mm);
}

function checkin(day: number, opts: Partial<Checkin> & { at?: [number, number] } = {}): Checkin {
  const date = dateForDay(day, START);
  const reps = Object.fromEntries(requiredReps(day).map((k) => [k, true]));
  const [h, m] = opts.at ?? [7, 0];
  return {
    userId: 'u1',
    date,
    day,
    squad: 'A',
    reps,
    fuel: {},
    word: false,
    repsAt: hst(date, h, m),
    postedAt: hst(date, h, m),
    ...opts,
  };
}

/** Hit every day in `days`, nothing else. */
function hitDays(days: number[], userId = 'u1') {
  return days.map((d) => checkin(d, { userId }));
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('dates', () => {
  it('computes local dates in Honolulu', () => {
    // 11pm HST on the 4th is 9am UTC on the 5th.
    expect(localDate(hst('2027-01-04', 23), TZ)).toBe('2027-01-04');
  });
  it('numbers days from Day 1', () => {
    expect(dayNumber(START, START)).toBe(1);
    expect(dayNumber(addDays(START, 41), START)).toBe(42);
    expect(challengePhase(addDays(START, -5), START)).toEqual({ kind: 'before', daysUntil: 5 });
    expect(challengePhase(addDays(START, 42), START)).toEqual({ kind: 'done' });
    expect(challengePhase(START, null)).toEqual({ kind: 'unset' });
  });
});

describe('program by day', () => {
  it('only push-ups on Day 1, sit-ups from Day 15, squats from Day 29', () => {
    expect(requiredReps(1)).toEqual(['push']);
    expect(requiredReps(14)).toEqual(['push']);
    expect(requiredReps(15)).toEqual(['push', 'sit']);
    expect(requiredReps(28)).toEqual(['push', 'sit']);
    expect(requiredReps(29)).toEqual(['push', 'sit', 'squat']);
  });
  it('fuel rules follow the same days', () => {
    expect(activeFuel(1)).toEqual(['water']);
    expect(activeFuel(15)).toEqual(['water', 'sugar']);
    expect(activeFuel(42)).toEqual(['water', 'sugar', 'protein']);
  });
  it('links readings to YouVersion ESV', () => {
    expect(readingUrl(readingFor(1))).toBe('https://www.bible.com/bible/59/JHN.1.ESV');
    expect(readingUrl(readingFor(42))).toBe('https://www.bible.com/bible/59/2TI.1.ESV');
  });
});

describe('the hit rule', () => {
  it('reps completed at 8:59 pm count', () => {
    expect(isHit(checkin(3, { at: [20, 59] }), TZ)).toBe(true);
  });
  it('reps completed at 9:01 pm do not count', () => {
    expect(isHit(checkin(3, { at: [21, 1] }), TZ)).toBe(false);
  });
  it('9:00 pm exactly does not count', () => {
    expect(isHit(checkin(3, { at: [21, 0] }), TZ)).toBe(false);
  });
  it('missing a required set is not a hit', () => {
    expect(isHit(checkin(20, { reps: { push: true } }), TZ)).toBe(false);
  });
  it('keeps the first completion time across uncheck and recheck', () => {
    const t1 = hst(START, 8);
    const t2 = hst(START, 22);
    expect(nextRepsAt(null, { push: true }, 1, t1)).toBe(t1);
    expect(nextRepsAt(t1, { push: true }, 1, t2)).toBe(t1); // still complete: keep original
    expect(nextRepsAt(t1, { push: false }, 1, t2)).toBe(null); // unchecked: cleared
    expect(nextRepsAt(null, { push: true }, 1, t2)).toBe(t2); // rechecked later: new time
  });
  it('fuel and Word do not affect the hit', () => {
    expect(isHit(checkin(3, { fuel: {}, word: false }), TZ)).toBe(true);
  });
});

describe('stats and the $100 rule', () => {
  const today = (day: number) => dateForDay(day, START);

  it('today is never a miss until it ends', () => {
    const s = computeStats(hitDays([1, 2]), START, today(3), TZ);
    expect(s.misses).toBe(0);
    expect(s.hits).toBe(2);
    expect(s.streak).toBe(2);
    expect(s.grid.slice(0, 4)).toEqual(['hit', 'hit', 'today', 'ahead']);
  });

  it('streak counts from today when today is hit', () => {
    const s = computeStats(hitDays([1, 2, 3]), START, today(3), TZ);
    expect(s.streak).toBe(3);
    expect(s.hitToday).toBe(true);
  });

  it('flags missed yesterday', () => {
    const s = computeStats(hitDays([1, 2, 3]), START, today(5), TZ);
    expect(s.missedYesterday).toBe(true);
    expect(s.streak).toBe(0);
  });

  it('two misses in a row flips to out of the money', () => {
    const s = computeStats(hitDays([1, 2, 5]), START, today(6), TZ);
    expect(s.twoInARow).toBe(true);
    expect(s.outOfTheMoney).toBe(true);
  });

  it('a 7th miss flips to out of the money', () => {
    // Miss every other day: days 2,4,6,8,10,12,14 = 7 misses, never two in a row.
    const hit = range(1, 15).filter((d) => d % 2 === 1);
    const s = computeStats(hitDays(hit), START, today(15), TZ);
    expect(s.misses).toBe(7);
    expect(s.twoInARow).toBe(false);
    expect(s.outOfTheMoney).toBe(true);
    expect(s.missesLeft).toBe(0);
  });

  it('two misses in one week, not back to back, flips to out of the money', () => {
    const hit = range(1, 7).filter((d) => d !== 3 && d !== 6);
    const s = computeStats(hitDays(hit), START, today(8), TZ);
    expect(s.misses).toBe(2);
    expect(s.twoInARow).toBe(false);
    expect(s.twoInAWeek).toBe(true);
    expect(s.outOfTheMoney).toBe(true);
  });

  it('Sunday then Monday is two in a row, even across weeks', () => {
    const hit = range(1, 9).filter((d) => d !== 7 && d !== 8);
    const s = computeStats(hitDays(hit), START, today(10), TZ);
    expect(s.twoInAWeek).toBe(false);
    expect(s.twoInARow).toBe(true);
    expect(s.outOfTheMoney).toBe(true);
  });

  it('knows when this week\'s miss is spent', () => {
    const s = computeStats(hitDays([1, 3]), START, today(4), TZ);
    expect(s.weekMissUsed).toBe(true);
    expect(s.outOfTheMoney).toBe(false);
    const next = computeStats(hitDays([1, 3, 4, 5, 6, 7]), START, today(8), TZ);
    expect(next.weekMissUsed).toBe(false); // a new week, a new miss
  });

  it('one miss a week, never two in a row, keeps the standard with 1,800 reps', () => {
    const missed = [3, 10, 17, 24, 31, 38];
    const hit = range(1, 42).filter((d) => !missed.includes(d));
    const s = computeStats(hitDays(hit), START, addDays(START, 42), TZ);
    expect(s.hits).toBe(36);
    expect(s.keptTheStandard).toBe(true);
    expect(s.countedReps).toBe(1800);
  });

  it('counts total reps per checked required set', () => {
    const all = range(1, 42).map((d) => checkin(d));
    const s = computeStats(all, START, addDays(START, 42), TZ);
    expect(s.totalReps).toBe(2100);
  });

  it('a check-in posted after 9 pm shows but is a miss', () => {
    const s = computeStats([checkin(1, { at: [21, 30] })], START, today(2), TZ);
    expect(s.misses).toBe(1);
    expect(s.hits).toBe(0);
  });
});

describe('points', () => {
  it('scores a full Day 1 check-in', () => {
    const c = checkin(1, { fuel: { water: true }, word: true });
    expect(checkinPoints(c, TZ)).toBe(1 + 3 + 1 + 1);
  });
  it('ignores fuel rules that are not active yet', () => {
    const c = checkin(1, { fuel: { water: true, sugar: true, protein: true } });
    expect(checkinPoints(c, TZ)).toBe(1 + 3 + 1);
  });
  it('a late check-in still earns posting and bonus points', () => {
    const c = checkin(1, { at: [22, 0], fuel: { water: true } });
    expect(checkinPoints(c, TZ)).toBe(1 + 1);
  });
  it('ranks individuals by points, then hits, then streak', () => {
    const ranked = rankIndividuals([
      { userId: 'a', points: 10, hits: 2, streak: 1 },
      { userId: 'b', points: 12, hits: 2, streak: 1 },
      { userId: 'c', points: 10, hits: 3, streak: 0 },
      { userId: 'd', points: 10, hits: 3, streak: 2 },
    ]);
    expect(ranked.map((r) => r.userId)).toEqual(['b', 'd', 'c', 'a']);
  });
  it('squad score adds a bonus when every man hits, divided by squad size', () => {
    const members = ['u1', 'u2', 'u3'];
    const day1 = members.map((u) => checkin(1, { userId: u })); // all hit: 3*4 + 5
    const day2 = [checkin(2, { userId: 'u1' })]; // one man: 4, no bonus
    const { total, score } = squadScore({ letter: 'A', memberIds: members, checkins: [...day1, ...day2] }, TZ);
    expect(total).toBe(12 + 5 + 4);
    expect(score).toBe(7);
  });
});
