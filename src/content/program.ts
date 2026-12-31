// Program content kept as data so it can change per cohort without touching logic.

export const CHALLENGE_DAYS = 42;
export const HIT_CUTOFF_HOUR = 21; // 9:00 pm local
export const HITS_TO_KEEP_100 = 36;
export const MISSES_ALLOWED = CHALLENGE_DAYS - HITS_TO_KEEP_100; // 6
// Men pay their $100 here. An admin marks them paid in the app.
export const PAY_URL = 'https://www.paypal.com/ncp/payment/PLB-ETL8CC47NJSM';

export const REPS_PER_SET = 35;
// All 42 days is 2,940 reps. One miss a week (35, 35, 70, 70, 105, 105) leaves 2,520.
export const REPS_TO_KEEP_100 = 2520;

export type RepKey = 'push' | 'sit' | 'squat';
export type FuelKey = 'water' | 'sugar' | 'protein';

export interface Phase {
  number: 1 | 2 | 3;
  firstDay: number;
  lastDay: number;
  rep: { key: RepKey; label: string };
  fuel: { key: FuelKey; label: string };
}

// Each phase adds one rep set and one fuel rule. Everything stacks.
export const PHASES: Phase[] = [
  { number: 1, firstDay: 1, lastDay: 14, rep: { key: 'push', label: `${REPS_PER_SET} push-ups` }, fuel: { key: 'water', label: 'Water is my only drink' } },
  { number: 2, firstDay: 15, lastDay: 28, rep: { key: 'sit', label: `${REPS_PER_SET} sit-ups` }, fuel: { key: 'sugar', label: 'No refined sugar (fruit is fine)' } },
  { number: 3, firstDay: 29, lastDay: 42, rep: { key: 'squat', label: `${REPS_PER_SET} squats` }, fuel: { key: 'protein', label: 'Protein at every meal' } },
];

export interface Reading {
  book: string; // display name
  usfm: string; // YouVersion book code
  chapter: number;
}

export interface Week {
  number: number;
  theme: string;
  readings: Reading[]; // 7 entries, days 1 to 7 of the week
}

const r = (book: string, usfm: string, chapter: number): Reading => ({ book, usfm, chapter });

export const WEEKS: Week[] = [
  { number: 1, theme: 'Identity', readings: [r('John', 'JHN', 1), r('John', 'JHN', 15), r('Romans', 'ROM', 8), r('Galatians', 'GAL', 4), r('Ephesians', 'EPH', 1), r('Ephesians', 'EPH', 2), r('1 John', '1JN', 3)] },
  { number: 2, theme: 'Surrender', readings: [r('Luke', 'LUK', 9), r('Matthew', 'MAT', 6), r('Romans', 'ROM', 6), r('Romans', 'ROM', 12), r('Philippians', 'PHP', 2), r('James', 'JAS', 1), r('Psalm', 'PSA', 51)] },
  { number: 3, theme: 'Renewal', readings: [r('Psalm', 'PSA', 1), r('2 Corinthians', '2CO', 4), r('2 Corinthians', '2CO', 5), r('Ephesians', 'EPH', 4), r('Colossians', 'COL', 3), r('Philippians', 'PHP', 4), r('Romans', 'ROM', 5)] },
  { number: 4, theme: 'Strength', readings: [r('Joshua', 'JOS', 1), r('Proverbs', 'PRO', 3), r('1 Corinthians', '1CO', 9), r('1 Timothy', '1TI', 4), r('2 Timothy', '2TI', 2), r('Hebrews', 'HEB', 12), r('Isaiah', 'ISA', 40)] },
  { number: 5, theme: 'Brotherhood', readings: [r('Ecclesiastes', 'ECC', 4), r('Proverbs', 'PRO', 27), r('1 Samuel', '1SA', 18), r('Mark', 'MRK', 2), r('Acts', 'ACT', 2), r('Galatians', 'GAL', 6), r('Hebrews', 'HEB', 10)] },
  { number: 6, theme: 'Father Figure', readings: [r('Deuteronomy', 'DEU', 6), r('Psalm', 'PSA', 127), r('Luke', 'LUK', 15), r('John', 'JHN', 13), r('Ephesians', 'EPH', 6), r('1 Thessalonians', '1TH', 2), r('2 Timothy', '2TI', 1)] },
];

// YouVersion version id 59 = English Standard Version.
export const BIBLE_VERSION = { id: 59, abbr: 'ESV' };

export function readingUrl(reading: Reading): string {
  return `https://www.bible.com/bible/${BIBLE_VERSION.id}/${reading.usfm}.${reading.chapter}.${BIBLE_VERSION.abbr}`;
}

export function readingLabel(reading: Reading): string {
  return `${reading.book} ${reading.chapter}`;
}

export const RULE_LINE = 'One miss a week, never two in a row. Reps by 9pm. No makeups.';
