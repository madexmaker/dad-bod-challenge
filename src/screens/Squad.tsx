import { useCallback, useEffect, useMemo, useState } from 'react';
import { COPY } from '../content/copy';
import { EMOJI_FAMILIES, variantsOf } from '../content/emoji';
import { PHASES } from '../content/program';
import {
  addComment, deleteComment, leaderboardIndividuals, leaderboardSquads, setSquadEmoji, setSquadName,
  squadBoard, squadComments, squadFeed, squadGoals, takenEmojis, watchSquad, type SquadGoalRow,
  type BoardRow, type Comment, type Context, type FeedItem, type IndividualRow, type SquadRow,
} from '../lib/api';
import { activeFuel, requiredReps } from '../lib/rules';
import { SquadGoalTable } from './Goal';
import { Avatar, ErrorLine, Loading, SquadDot, squadLabel, usePhotos, useSquadColors } from '../ui';

interface Props {
  ctx: Context;
  userId: string;
  onSquadChanged: () => void;
}

type View = 'squad' | 'men' | 'squads';

export function Squad({ ctx, userId, onSquadChanged }: Props) {
  const [view, setView] = useState<View>(ctx.squad ? 'squad' : 'men');
  return (
    <main>
      <div className="segment" role="tablist">
        <button role="tab" aria-selected={view === 'squad'} className={view === 'squad' ? 'active' : ''} onClick={() => setView('squad')}>My squad</button>
        <button role="tab" aria-selected={view === 'men'} className={view === 'men' ? 'active' : ''} onClick={() => setView('men')}>Men</button>
        <button role="tab" aria-selected={view === 'squads'} className={view === 'squads' ? 'active' : ''} onClick={() => setView('squads')}>Squads</button>
      </div>
      {view === 'squad' && <MySquad ctx={ctx} userId={userId} onSquadChanged={onSquadChanged} />}
      {view === 'men' && <MenBoard userId={userId} />}
      {view === 'squads' && <SquadsBoard mine={ctx.squad} />}
    </main>
  );
}

// ---------------------------------------------------------------- my squad

function MySquad({ ctx, userId, onSquadChanged }: Props) {
  const letter = ctx.squad;
  const [board, setBoard] = useState<BoardRow[] | null>(null);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [goals, setGoals] = useState<SquadGoalRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const colors = useSquadColors();
  const pics = usePhotos();

  const load = useCallback(async () => {
    if (!letter) return;
    try {
      const [b, f, c, g] = await Promise.all([squadBoard(letter), squadFeed(letter), squadComments(letter), squadGoals(letter).catch(() => [])]);
      setBoard(b);
      setFeed(f);
      setComments(c);
      setGoals(g);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [letter]);

  useEffect(() => {
    load();
    if (!letter) return;
    return watchSquad(letter, load);
  }, [letter, load]);

  if (!letter) return <div className="card">{COPY.squad.unassigned}</div>;
  if (!board) return <><ErrorLine error={error} /><Loading /></>;

  const label = squadLabel(letter, ctx.squadName, ctx.squadEmoji);
  const live = ctx.squadMen >= 3;
  const names = new Map(board.map((m) => [m.userId, m.name]));
  const color = colors.get(letter) ?? null;

  return (
    <>
      <h2 className="with-dot"><SquadDot color={color} />{label}</h2>
      <p className="sub">{live ? COPY.squad.live(`Squad ${letter}`, ctx.squadMen) : COPY.squad.forming(`Squad ${letter}`, ctx.squadMen)}</p>
      <ErrorLine error={error} />
      {live && <Identity ctx={ctx} onSaved={onSquadChanged} />}

      <h3>Standings</h3>
      <table className="board">
        <tbody>
          {board.map((m) => (
            <tr key={m.userId} className={m.userId === userId ? 'me' : ''}>
              <td>
                <div className="who">
                  <Avatar name={m.name} color={color} photo={pics.get(m.userId)} />
                  <div>
                    <b className="name">{m.name}</b>{m.isCaptain && <span className="pill" style={{ marginLeft: 6 }}>Captain</span>}
                    <div className="small muted">{m.church}{m.goal ? ` · ${m.goal}` : ''}</div>
                    {(m.hitToday || m.outOfTheMoney) && (
                      <div className="chips">
                        {m.hitToday && <span className="pill gold">Today ✓</span>}
                        {m.outOfTheMoney && <span className="pill out">Out of the money</span>}
                      </div>
                    )}
                  </div>
                </div>
              </td>
              <td className="num"><b>{m.hits}</b>/36<div className="small muted">{m.streak} streak</div></td>
            </tr>
          ))}
        </tbody>
      </table>

      {goals.some((g) => g.week > 0) && (
        <>
          <h3>Goal tests</h3>
          <SquadGoalTable rows={goals} names={names} me={userId} />
          <p className="helper">{COPY.squad.goalsPrivate}</p>
        </>
      )}

      <h3>Feed</h3>
      {feed.length === 0 && <p className="muted">No check-ins yet. Be the first.</p>}
      {feed.map((item, i) => (
        <FeedCard key={`${item.userId}-${item.date}`} item={item} index={i} userId={userId} names={names} color={color} pics={pics}
          comments={comments.filter((c) => c.toUser === item.userId && c.date === item.date)} onChange={load} />
      ))}
    </>
  );
}

function FeedCard({ item, index, userId, names, color, pics, comments, onChange }: {
  item: FeedItem; index: number; userId: string; names: Map<string, string>; color: string | null; pics: Map<string, string>; comments: Comment[]; onChange: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const placeholder = COPY.squad.commentPlaceholders[index % COPY.squad.commentPlaceholders.length];
  const repLabel = Object.fromEntries(PHASES.map((p) => {
    const name = p.rep.label.replace(/^\d+ /, '');
    return [p.rep.key, name[0].toUpperCase() + name.slice(1)];
  }));
  const fuelLabel: Record<string, string> = { water: 'Water', sugar: 'No sugar', protein: 'Protein' };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await addComment(item.userId, item.date, userId, text);
      setText('');
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <article className="card post">
      <header className="post-head">
        <Avatar name={item.name} color={color} photo={pics.get(item.userId)} size={44} />
        <b className="name">{item.name}</b>
        <span className="small muted">Day {item.day}</span>
      </header>
      {item.feel && <div className="feel">{item.feel}</div>}
      <span className={item.counts ? 'pill gold' : 'pill'}>{item.counts ? 'Day counts ✓' : 'Doesn\'t count yet'}</span>
      <div className="chips">
        {requiredReps(item.day).map((k) => <span key={k} className={`chip${item.reps[k] ? ' done' : ''}`}>{repLabel[k]}</span>)}
        {item.fuel && activeFuel(item.day).map((k) => <span key={k} className={`chip${item.fuel![k] ? ' done' : ''}`}>{fuelLabel[k]}</span>)}
        {item.word != null && <span className={`chip${item.word ? ' done' : ''}`}>Word</span>}
      </div>
      {item.note && <p className="caption">{item.note}</p>}

      <div className="thread" aria-label={`Comments on ${item.name}'s check-in`}>
        {comments.map((c) => {
          const who = names.get(c.byUser);
          return (
            <div key={c.id} className="comment">
              <Avatar name={who ?? 'Admin'} color={who ? color : null} photo={pics.get(c.byUser)} size={28} />
              <div className="comment-body">
                <b className="name">{who ?? 'Admin'}</b>
                <span>{c.text}</span>
              </div>
              {c.byUser === userId && (
                <button className="linkbtn small" onClick={async () => { await deleteComment(c.id); onChange(); }}>Delete</button>
              )}
            </div>
          );
        })}
        <form onSubmit={send} className="row comment-form">
          <input type="text" maxLength={500} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} aria-label="Comment" />
          <button className="btn small" disabled={!text.trim()}>Send</button>
        </form>
      </div>
      <ErrorLine error={error} />
    </article>
  );
}

// ---------------------------------------------------------------- name and emoji

function Identity({ ctx, onSaved }: { ctx: Context; onSaved: () => void }) {
  const [name, setName] = useState(ctx.squadName ?? '');
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await setSquadName(name);
      setSaved(true);
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="card">
      <form onSubmit={saveName}>
        <label className="field" style={{ marginTop: 0 }}><span>Squad name</span>
          <div className="row">
            <button type="button" className="btn secondary small" onClick={() => setPicking(true)} aria-label="Pick squad emoji" style={{ fontSize: 24 }}>
              {ctx.squadEmoji ?? '＋'}
            </button>
            <input type="text" maxLength={30} value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} placeholder={`Squad ${ctx.squad}`} />
            <button className="btn small">Save</button>
          </div>
        </label>
      </form>
      {saved && <p className="ok">Saved.</p>}
      <ErrorLine error={error} />
      {picking && <EmojiSheet current={ctx.squadEmoji} letter={ctx.squad!} onClose={() => setPicking(false)} onPicked={() => { setPicking(false); onSaved(); }} />}
    </div>
  );
}

function EmojiSheet({ current, letter, onClose, onPicked }: { current: string | null; letter: string; onClose: () => void; onPicked: () => void }) {
  const [taken, setTaken] = useState<Map<string, string> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    takenEmojis().then(setTaken).catch((err) => setError((err as Error).message));
  }, []);

  async function pick(e: string) {
    setError(null);
    try {
      await setSquadEmoji(e);
      onPicked();
    } catch (err) {
      setError((err as Error).message);
      takenEmojis().then(setTaken).catch(() => {});
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Pick your squad's emoji">
        <div className="spread"><h3 style={{ margin: 0 }}>Pick your emoji</h3><button className="linkbtn" onClick={onClose}>Close</button></div>
        <p className="small muted">No two squads share the same one. Faded ones are taken.</p>
        <ErrorLine error={error} />
        {!taken ? <Loading /> : EMOJI_FAMILIES.map((f) => (
          <div key={f.name}>
            <div className="section-title">{f.name}</div>
            <div className="emoji-grid">
              {f.bases.flatMap((b) => variantsOf(f, b)).map((e) => {
                const by = taken.get(e);
                const takenByOther = by && by !== letter;
                return (
                  <button key={e} className={e === current ? 'current' : ''} disabled={!!takenByOther}
                    title={takenByOther ? `taken by Squad ${by}` : undefined}
                    aria-label={takenByOther ? `${e}, taken by Squad ${by}` : e} onClick={() => pick(e)}>
                    {e}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- leaderboards

function MenBoard({ userId }: { userId: string }) {
  const [rows, setRows] = useState<IndividualRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { leaderboardIndividuals().then(setRows).catch((e) => setError((e as Error).message)); }, []);
  const mine = useMemo(() => rows?.find((r) => r.userId === userId), [rows, userId]);
  const colors = useSquadColors();
  const pics = usePhotos();
  if (!rows) return <><ErrorLine error={error} /><Loading /></>;
  return (
    <>
      <h2>The Men</h2>
      <p className="sub">Points for showing up, hitting your reps, fuel and the Word.{mine ? ` You're #${mine.rank}.` : ''}</p>
      <table className="board">
        <thead><tr><th>#</th><th>Man</th><th className="num">Points</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.userId} className={r.userId === userId ? 'me' : ''}>
              <td>{r.rank}</td>
              <td>
                <div className="who">
                  <Avatar name={r.name} color={r.squad ? colors.get(r.squad) : null} photo={pics.get(r.userId)} size={36} />
                  <div><b className="name">{r.name}</b><div className="small muted">{r.church}{r.squad ? ` · Squad ${r.squad}` : ''}</div></div>
                </div>
              </td>
              <td className="num"><b>{r.points}</b><div className="small muted">{r.hits} hits · {r.streak} streak</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function SquadsBoard({ mine }: { mine: string | null }) {
  const [rows, setRows] = useState<SquadRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { leaderboardSquads().then(setRows).catch((e) => setError((e as Error).message)); }, []);
  const colors = useSquadColors();
  if (!rows) return <><ErrorLine error={error} /><Loading /></>;
  return (
    <>
      <h2>The Squads</h2>
      <p className="sub">Squad score is points per man, plus 5 for every day the whole squad hits.</p>
      <table className="board">
        <thead><tr><th>#</th><th>Squad</th><th className="num">Score</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.letter} className={r.letter === mine ? 'me' : ''}>
              <td>{r.rank}</td>
              <td><b className="name with-dot"><SquadDot color={colors.get(r.letter)} />{squadLabel(r.letter, r.name, r.emoji)}</b><div className="small muted">{r.men} men</div></td>
              <td className="num"><b>{r.score}</b><div className="small muted">{r.total} total</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
