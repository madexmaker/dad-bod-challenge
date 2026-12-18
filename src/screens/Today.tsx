import { useEffect, useMemo, useState } from 'react';
import { COPY } from '../content/copy';
import { PHASES, readingLabel, readingUrl, REPS_PER_SET } from '../content/program';
import { postCheckin, type StoredCheckin } from '../lib/api';
import {
  activeFuel, challengePhase, computeStats, dailyRepTotal, readingFor, repsComplete, requiredReps, weekFor,
} from '../lib/rules';
import { ErrorLine, formatDate, Toggle } from '../ui';
import { InstallNudge } from './InstallCard';

interface Props {
  today: string;
  startDate: string | null;
  timeZone: string;
  checkins: StoredCheckin[];
  onPosted: (c: StoredCheckin) => void;
}

const repLabel = Object.fromEntries(PHASES.map((p) => [p.rep.key, p.rep.label]));
const fuelLabel = Object.fromEntries(PHASES.map((p) => [p.fuel.key, p.fuel.label]));

export function resultLine(c: StoredCheckin): string {
  if (c.counts) return COPY.today.postedCounts;
  if (!repsComplete(c.reps, c.day)) return COPY.today.postedNotYet;
  return COPY.today.postedLate;
}

export function Today({ today, startDate, timeZone, checkins, onPosted }: Props) {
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
    return <main><h2>{COPY.today.notSetHeading}</h2><p className="sub">{COPY.today.notSet}</p><InstallNudge /></main>;
  }
  if (phase.kind === 'before') {
    return <main><h2>Day 0.</h2><p className="sub">{COPY.today.before(formatDate(startDate!))}</p>
      <div className="card"><b>Day 1:</b> 25 push-ups. Water is your only drink. Read John 1.</div><InstallNudge /></main>;
  }
  if (phase.kind === 'done') {
    return (
      <main>
        <h2>{stats.outOfTheMoney ? COPY.today.doneOut : COPY.today.doneKept}</h2>
        <div className="tiles">
          <div className="tile"><div className="big">{stats.hits}</div><div className="lbl">days hit</div></div>
          <div className="tile"><div className="big">{stats.totalReps.toLocaleString()}</div><div className="lbl">total reps</div></div>
        </div>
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

  return (
    <main>
      <h2>Day {day}</h2>
      <p className="sub">Week {week.number}: {week.theme}. Today's reps: {dailyRepTotal(day)}.</p>

      {stats.outOfTheMoney ? (
        <div className="card warn">{COPY.today.outOfMoney}</div>
      ) : stats.missedYesterday ? (
        <div className="card warn">{COPY.today.missedYesterday}</div>
      ) : null}

      <InstallNudge />

      <div className="section-title">Body</div>
      {requiredReps(day).map((k) => (
        <Toggle key={k} on={!!reps[k]} onChange={(v) => setReps({ ...reps, [k]: v })}
          label={repLabel[k] ?? `${REPS_PER_SET} ${k}`} tag={COPY.today.countsTag} />
      ))}

      <div className="section-title">Fuel</div>
      {activeFuel(day).map((k) => (
        <Toggle key={k} on={!!fuel[k]} onChange={(v) => setFuel({ ...fuel, [k]: v })} label={fuelLabel[k]} tag={COPY.today.bonusTag} />
      ))}

      <div className="section-title">Word</div>
      <Toggle on={word} onChange={setWord} tag={COPY.today.bonusTag}
        label={<>Read {readingLabel(reading)}</>} />
      <p className="helper">
        <a href={readingUrl(reading)} target="_blank" rel="noopener noreferrer">Open {readingLabel(reading)} in YouVersion (ESV)</a>
      </p>

      <div className="section-title">Soul</div>
      <label className="field">
        <input type="text" maxLength={20} placeholder={COPY.today.feelPlaceholder} value={feel} onChange={(e) => setFeel(e.target.value)} aria-label="One honest word" />
      </label>
      <label className="field">
        <textarea maxLength={280} placeholder={COPY.today.notePlaceholder} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note to the squad" />
        <span className="helper">{note.length} / 280</span>
      </label>

      <ErrorLine error={error} />
      <button className="btn" onClick={submit} disabled={busy}>{existing ? COPY.today.update : COPY.today.post}</button>
      {result && <p className="ok" role="status">{result}</p>}
    </main>
  );
}
