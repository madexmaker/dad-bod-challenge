import { useEffect, useState } from 'react';
import { confirmGoalTest, squadBoard, squadFeed, squadGoals, watchSquad, type BoardRow, type Context, type FeedItem, type SquadGoalRow } from '../lib/api';
import { SquadGoalTable } from './Goal';
import { activeFuel, requiredReps } from '../lib/rules';
import { ErrorLine, Loading, squadLabel } from '../ui';

const fuelLabel: Record<string, string> = { water: 'Water', sugar: 'No sugar', protein: 'Protein' };
const repLabel: Record<string, string> = { push: 'Push-ups', sit: 'Sit-ups', squat: 'Squats' };

/** The Captain's view of his men: standings plus each man's full check-ins. */
export function Captain({ ctx, userId }: { ctx: Context; userId: string }) {
  const letter = ctx.squad!;
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [goals, setGoals] = useState<SquadGoalRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      Promise.all([squadBoard(letter), squadFeed(letter), squadGoals(letter).catch(() => [])])
        .then(([b, f, g]) => { setBoard(b); setFeed(f); setGoals(g); })
        .catch((e) => setError((e as Error).message));
    load();
    return watchSquad(letter, load);
  }, [letter]);

  if (!board) return <main><ErrorLine error={error} /><Loading /></main>;

  const needsNudge = board.filter((m) => !m.hitToday);

  return (
    <main>
      <h2>Captain</h2>
      <p className="sub">{squadLabel(letter, ctx.squadName, ctx.squadEmoji)}. Your men, everything they've logged.</p>
      {needsNudge.length > 0 ? (
        <div className="card warn">Not hit yet today: {needsNudge.map((m) => m.name).join(', ')}.</div>
      ) : (
        <div className="card"><b>Every man has hit today.</b></div>
      )}

      {goals.length > 0 && (
        <>
          <h3>Goal tests</h3>
          {goals.some((g) => g.week === 6 && !g.confirmed) && <p className="small">Confirm each man's Day 42 result once you've seen it. An admin confirms yours.</p>}
          <SquadGoalTable rows={goals} names={new Map(board.map((m) => [m.userId, m.name]))} me={userId} captainOf
            onConfirm={async (id) => { await confirmGoalTest(id); setGoals(await squadGoals(letter)); }} />
        </>
      )}

      {board.map((m) => {
        const theirs = feed.filter((f) => f.userId === m.userId).sort((a, b) => b.day - a.day);
        const latest = theirs[0];
        return (
          <article key={m.userId} className="card">
            <div className="spread">
              <b>{m.name}{m.isCaptain ? ' (you)' : ''}</b>
              {m.outOfTheMoney ? <span className="pill out">Out of the money</span> : m.hitToday ? <span className="pill gold">Today ✓</span> : <span className="pill">Not yet</span>}
            </div>
            <div className="small muted">{m.church}{m.goal ? ` · ${m.goal}` : ''}</div>
            <div className="tiles" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 10 }}>
              <div><b>{m.hits}</b><div className="small muted">hits</div></div>
              <div><b>{m.misses ?? 0}</b><div className="small muted">misses</div></div>
              <div><b>{m.streak}</b><div className="small muted">streak</div></div>
              <div><b>{(m.totalReps ?? 0).toLocaleString()}</b><div className="small muted">reps</div></div>
            </div>
            {latest ? (
              <>
                <div className="small muted" style={{ marginTop: 10 }}>Latest: Day {latest.day}{latest.feel ? `, "${latest.feel}"` : ''}</div>
                <div className="chips">
                  {requiredReps(latest.day).map((k) => <span key={k} className={`chip${latest.reps[k] ? ' done' : ''}`}>{repLabel[k]}</span>)}
                  {activeFuel(latest.day).map((k) => <span key={k} className={`chip${latest.fuel?.[k] ? ' done' : ''}`}>{fuelLabel[k]}</span>)}
                  <span className={`chip${latest.word ? ' done' : ''}`}>Word</span>
                </div>
                {latest.note && <p className="small">{latest.note}</p>}
              </>
            ) : <p className="small muted">No check-ins yet.</p>}
          </article>
        );
      })}
      <p className="helper">You see your men's fuel and reading. Their email, age, weight and body fat stay with the admins.</p>
    </main>
  );
}
