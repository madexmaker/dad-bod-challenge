import { useEffect, useMemo, useState } from 'react';
import { COPY } from '../content/copy';
import { PHASES, readingLabel, readingUrl, REPS_PER_SET, RULE_LINE } from '../content/program';
import { postCheckin, type StoredCheckin } from '../lib/api';
import {
  activeFuel, challengePhase, computeStats, dateForDay, type DayCell, readingFor, repsComplete, requiredReps, weekFor,
} from '../lib/rules';
import { ErrorLine, formatDate, TopBar } from '../ui';
import { InstallNudge } from './InstallCard';
import { GoalProgress } from './Goal';
import { PayCard } from './PayCard';
import { testWeekFor, type GoalType } from '../content/goals';

interface Props {
  today: string;
  startDate: string | null;
  timeZone: string;
  checkins: StoredCheckin[];
  onPosted: (c: StoredCheckin) => void;
  goalType: GoalType | null;
  goalTarget: number | null;
}

const repLabel = Object.fromEntries(PHASES.map((p) => [p.rep.key, p.rep.label]));
const fuelLabel = Object.fromEntries(PHASES.map((p) => [p.fuel.key, p.fuel.label]));

export function resultLine(c: StoredCheckin): string {
  if (c.counts) return COPY.today.postedCounts;
  if (!repsComplete(c.reps, c.day)) return COPY.today.postedNotYet;
  return COPY.today.postedLate;
}

export function Today({ today, startDate, timeZone, checkins, onPosted, goalType, goalTarget }: Props) {
  const phase = challengePhase(today, startDate);
  const stats = useMemo(() => computeStats(checkins, startDate, today, timeZone), [checkins, startDate, today, timeZone]);
  const existing = checkins.find((c) => c.date === today) ?? null;

  const [reps, setReps] = useState<Record<string, boolean>>({});
  const [fuel, setFuel] = useState<Record<string, boolean>>({});
  const [word, setWord] = useState(false);
  const [feel, setFeel] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    setReps(existing?.reps ?? {});
    setFuel(existing?.fuel ?? {});
    setWord(existing?.word ?? false);
    setFeel(existing?.feel ?? '');
    setNote(existing?.note ?? '');
    setResult(existing ? resultLine(existing) : null);
    // Reset only when the stored check-in changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.date, existing?.postedAt, existing?.repsAt]);

  if (phase.kind === 'unset') {
    return <main className="t2"><TopBar right={formatDate(today)} /><h2>{COPY.today.notSetHeading}</h2><p className="sub">{COPY.today.notSet}</p><InstallNudge /></main>;
  }
  if (phase.kind === 'before') {
    return <main className="t2"><TopBar right={formatDate(today)} /><h2>Day 0.</h2><p className="sub">{COPY.today.before(formatDate(startDate!))}</p>
      <div className="card"><b>Day 1:</b> {REPS_PER_SET} push-ups. Water is your only drink. Read {readingLabel(readingFor(1))}.</div><PayCard /><InstallNudge /></main>;
  }
  if (phase.kind === 'done') {
    return (
      <main className="t2">
        <TopBar right={formatDate(today)} />
        <h2>{stats.outOfTheMoney ? COPY.today.doneOut : COPY.today.doneKept}</h2>
        <div className="tiles">
          <div className="tile"><div className="big">{stats.hits}</div><div className="lbl">days hit</div></div>
          <div className="tile"><div className="big">{stats.totalReps.toLocaleString()}</div><div className="lbl">total reps</div></div>
        </div>
        {goalType && goalTarget && <GoalProgress type={goalType} target={goalTarget} day={43} />}
      </main>
    );
  }

  const day = phase.day;
  const week = weekFor(day);
  const reading = readingFor(day);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const saved = await postCheckin({ reps, fuel, word, feel: feel.trim(), note: note.trim() });
      setResult(resultLine(saved));
      onPosted(saved);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const weekDays = Array.from({ length: 7 }, (_, i) => (week.number - 1) * 7 + 1 + i);
  const repKeys = requiredReps(day);
  const fuelKeys = activeFuel(day);
  const readingName = readingLabel(reading);

  return (
    <main className="t2">
      <TopBar right={formatDate(today)} />

      <div className="t2-eyebrow">Week {week.number} <span aria-hidden>·</span> {week.theme}</div>
      <h2 className="t2-day">Day {day}<span className="t2-of"> of 42</span></h2>

      <ol className="t2-week" aria-label={`Week ${week.number}`}>
        {weekDays.map((d) => {
          const cell = stats.grid[d - 1];
          const date = startDate ? dateForDay(d, startDate) : today;
          return (
            <li key={d} className={`t2-dot ${cell}`} aria-label={`Day ${d}: ${CELL_TEXT[cell]}`}>
              <span className="t2-wd" aria-hidden>{weekdayLetter(date)}</span>
              <span className="t2-circle" aria-hidden>{cell === 'hit' || cell === 'today-hit' ? <Check /> : cell === 'miss' ? '×' : ''}</span>
              <span className="t2-dn" aria-hidden>{d}</span>
            </li>
          );
        })}
      </ol>

      <div className="t2-stats">
        <div><b className={stats.streak > 0 ? 'gold' : ''}>{stats.streak}</b><span>Streak</span></div>
        <div><b>{stats.hits}<i>/36</i></b><span>Days hit</span></div>
        <div><b className={stats.weekMissUsed ? 'used' : ''}>{stats.weekMissUsed ? 'Used' : 'Open'}</b><span>Week's miss</span></div>
      </div>

      {stats.outOfTheMoney ? (
        <p className="t2-alert">{COPY.today.outOfMoney}</p>
      ) : stats.missedYesterday ? (
        <p className="t2-alert">{COPY.today.missedYesterday}</p>
      ) : stats.weekMissUsed ? (
        <p className="t2-alert">{COPY.today.weekMissUsed}</p>
      ) : null}

      {goalType && goalTarget && testWeekFor(day) != null && <GoalProgress type={goalType} target={goalTarget} day={day} compact />}

      <section className="t2-body" aria-labelledby="t2-body">
        <div className="t2-label" id="t2-body"><span>Body</span><span className="gold">{COPY.today.countsTag}</span></div>
        <div className={`t2-reps n${repKeys.length}`}>
          {repKeys.map((k) => {
            const on = !!reps[k];
            return (
              <button key={k} type="button" className={`t2-rep${on ? ' on' : ''}`} aria-pressed={on}
                aria-label={repLabel[k] ?? `${REPS_PER_SET} ${k}`} onClick={() => setReps({ ...reps, [k]: !on })}>
                <span className="t2-num">{REPS_PER_SET}</span>
                <span className="t2-what">{REP_WORD[k]}</span>
                {on && <span className="t2-tick"><Check /></span>}
              </button>
            );
          })}
        </div>
        <p className="t2-hint">{stats.hitToday ? 'Reps logged. Today counts.' : 'Tap when your reps are done. By 9pm.'}</p>
      </section>

      <section aria-labelledby="t2-bonus">
        <div className="t2-label" id="t2-bonus"><span>Bonus</span><span>Points, not the $100</span></div>
        <div className="t2-bonus">
          {fuelKeys.map((k) => (
            <Habit key={k} on={!!fuel[k]} onChange={(v) => setFuel({ ...fuel, [k]: v })}
              short={FUEL_SHORT[k]} label={fuelLabel[k]} />
          ))}
          <Habit on={word} onChange={setWord} short={readingName} label={`Read ${readingName}`} />
        </div>
        <a className="t2-link" href={readingUrl(reading)} target="_blank" rel="noopener noreferrer">Open {readingName} in YouVersion <span aria-hidden>→</span></a>
      </section>

      <section aria-labelledby="t2-soul">
        <div className="t2-label" id="t2-soul"><span>Soul</span></div>
        <input className="t2-word" type="text" maxLength={20} placeholder="One honest word" value={feel}
          onChange={(e) => setFeel(e.target.value)} aria-label="One honest word. How are you really doing?" />
        <textarea className="t2-note" maxLength={280} placeholder={COPY.today.notePlaceholder} value={note}
          onChange={(e) => setNote(e.target.value)} aria-label="Note to the squad" />
        <div className="t2-count">{note.length} / 280</div>
      </section>

      <ErrorLine error={error} />
      <button className="t2-post" onClick={submit} disabled={busy}>{existing ? COPY.today.update : COPY.today.post}</button>
      {result && <p className="t2-ok" role="status">{result}</p>}
      <p className="t2-rule">{RULE_LINE}</p>
      <InstallNudge />
    </main>
  );
}

const CELL_TEXT: Record<DayCell, string> = {
  hit: 'hit', miss: 'missed', today: 'today, not hit yet', 'today-hit': 'today, hit', ahead: 'ahead',
};
const REP_WORD: Record<string, string> = { push: 'Push-ups', sit: 'Sit-ups', squat: 'Squats' };
const FUEL_SHORT: Record<string, string> = { water: 'Water', sugar: 'No sugar', protein: 'Protein' };

function weekdayLetter(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return 'SMTWTFS'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function Check() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden>
      <path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Habit({ on, onChange, short, label }: { on: boolean; onChange: (v: boolean) => void; short: string; label: string }) {
  return (
    <button type="button" className={`t2-habit${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} onClick={() => onChange(!on)}>
      <span className="t2-hc">{on ? <Check /> : null}</span>
      <span className="t2-hl">{short}</span>
    </button>
  );
}
