import { useEffect, useState } from 'react';
import { COPY } from '../content/copy';
import { HITS_TO_KEEP_100 } from '../content/program';
import { globalStats, type Context, type GlobalStats } from '../lib/api';
import { ErrorLine, Loading } from '../ui';

const fmt = (n: number) => n.toLocaleString('en-US');

export function Stats({ ctx }: { ctx: Context }) {
  const [s, setS] = useState<GlobalStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { globalStats().then(setS).catch((e) => setError((e as Error).message)); }, [ctx.today]);
  const t = COPY.stats;

  if (!s) return <main><ErrorLine error={error} /><Loading /></main>;

  const started = s.day >= 1;
  const rate = s.possibleHits > 0 ? Math.round((s.hitsBeforeToday / s.possibleHits) * 100) : null;

  return (
    <main>
      <h2>{t.heading}</h2>
      <p className="sub">{t.sub}</p>

      {!started ? (
        <p className="callout" data-label="Before Day 1">{t.before(s.men)}</p>
      ) : s.day <= 42 && (
        <div className="callout" data-label={`Day ${s.day}`}>
          <div>{t.today(s.hitToday, s.men)}</div>
          <div className="meter" role="img" aria-label={`${s.hitToday} of ${s.men} men have hit today`}>
            <span style={{ width: `${s.men ? (s.hitToday / s.men) * 100 : 0}%` }} />
          </div>
        </div>
      )}

      <div className="tiles">
        <Tile big={fmt(s.men)} lbl="men in" />
        <Tile big={fmt(s.churches)} lbl={s.churches === 1 ? 'church' : 'churches'} />
        {started && <Tile big={fmt(s.totalReps)} lbl="reps, all of us" />}
        {started && <Tile big={fmt(s.totalHits)} lbl="days kept" />}
        {started && rate !== null && <Tile big={`${rate}%`} lbl={t.rate.toLowerCase()} />}
        {started && <Tile big={`${fmt(s.inTheMoney)}`} sub={`/${fmt(s.men)}`} lbl="still in the money" />}
        {started && <Tile big={fmt(s.chapters)} lbl="chapters of John read" />}
        {started && <Tile big={s.topStreak ? `${s.topStreak}` : '0'} lbl={s.topStreakName ? `day streak to beat (${s.topStreakName})` : 'day streak to beat'} />}
        {!started && <Tile big={fmt(s.squads)} lbl={s.squads === 1 ? 'squad formed' : 'squads formed'} />}
        {!started && <Tile big={`${HITS_TO_KEEP_100}`} sub="/42" lbl="days to keep your $100" />}
      </div>

      {started && s.byDay.length > 0 && <DayChart days={s.byDay} men={s.men} />}

      {s.byChurch.length > 0 && (
        <>
          <h3>Churches</h3>
          <table className="board">
            <thead><tr><th>Church</th><th className="num">Men</th>{started && <th className="num">Reps</th>}</tr></thead>
            <tbody>
              {s.byChurch.map((c) => (
                <tr key={c.name}>
                  <td><b>{c.name}</b></td>
                  <td className="num">{c.men}</td>
                  {started && <td className="num">{fmt(c.reps)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}

function Tile({ big, sub, lbl }: { big: string; sub?: string; lbl: string }) {
  return <div className="tile"><div className="big">{big}{sub && <span className="small muted">{sub}</span>}</div><div className="lbl">{lbl}</div></div>;
}

/** One bar per day: how many men hit. Tap or hover a bar to read it. */
function DayChart({ days, men }: { days: { day: number; hit: number }[]; men: number }) {
  const last = days[days.length - 1];
  const [picked, setPicked] = useState<number>(last.day);
  const [table, setTable] = useState(false);
  const max = Math.max(men, 1);
  const shown = days.find((d) => d.day === picked) ?? last;

  return (
    <>
      <h3>{COPY.stats.chartTitle}</h3>
      <div className="card chart">
        <div className="readout" aria-live="polite">
          <b>Day {shown.day}:</b> {shown.hit} of {men} men hit
        </div>
        <div className="plot">
          <span className="ymax">{men}</span>
          <div className="bars" style={{ gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
            {days.map((d) => (
              <button key={d.day} type="button" className={`bar${d.day === shown.day ? ' picked' : ''}`}
                aria-label={`Day ${d.day}: ${d.hit} of ${men} men hit`}
                onClick={() => setPicked(d.day)} onMouseEnter={() => setPicked(d.day)} onFocus={() => setPicked(d.day)}>
                <span style={{ height: `${(d.hit / max) * 100}%` }} />
              </button>
            ))}
          </div>
        </div>
        <div className="axis"><span>Day 1</span><span>Day {last.day}</span></div>
        <button type="button" className="linkbtn" onClick={() => setTable(!table)}>{table ? 'Hide the table' : 'Show as a table'}</button>
        {table && (
          <table className="board small">
            <thead><tr><th>Day</th><th className="num">Men who hit</th></tr></thead>
            <tbody>{days.map((d) => <tr key={d.day}><td>Day {d.day}</td><td className="num">{d.hit} of {men}</td></tr>)}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
