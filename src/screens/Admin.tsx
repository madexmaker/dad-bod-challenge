import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addAdmin, adminGoals, adminPayments, setPaid, adminRoster, adminSetGoal, type AdminGoal, allSquads, assignSquad, changeAdmin, listAdmins, refreshSquadColors, removeAdmin, removePhoto, setCaptain, setSquadColor, setStartDate,
  type SquadInfo,
  type AdminEntry, type Context, type RosterRow,
} from '../lib/api';
import { AdminGoalSheet } from './Goal';
import { targetText } from '../content/goals';
import { Avatar, ErrorLine, formatDate, Loading, SQUAD_COLORS, SquadDot, squadLabel, usePhotos } from '../ui';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');


export function Admin({ ctx, onChanged }: { ctx: Context; onChanged: () => void }) {
  const [roster, setRoster] = useState<RosterRow[] | null>(null);
  const [squads, setSquads] = useState<SquadInfo[]>([]);
  const [goals, setGoals] = useState<Map<string, AdminGoal>>(new Map());
  const [fixing, setFixing] = useState<RosterRow | null>(null);
  const [paid, setPaidSet] = useState<Set<string>>(new Set());
  const pics = usePhotos();
  const colorOf = new Map(squads.filter((q) => q.color).map((q) => [q.letter, q.color as string]));
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, s, g, p] = await Promise.all([adminRoster(), allSquads(), adminGoals().catch(() => new Map<string, AdminGoal>()),
        adminPayments().catch(() => new Set<string>())]);
      setPaidSet(p);
      setRoster(r);
      setSquads(s);
      setGoals(g);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    roster?.forEach((r) => r.squad && m.set(r.squad, (m.get(r.squad) ?? 0) + 1));
    return m;
  }, [roster]);
  const active = squads.filter((s) => (counts.get(s.letter) ?? 0) > 0);
  const nextLetter = LETTERS.find((l) => !counts.get(l));

  async function run(fn: () => Promise<unknown>, done?: string) {
    setError(null);
    setNote(null);
    try {
      await fn();
      if (done) setNote(done);
      await load();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!roster) return <main><ErrorLine error={error} /><Loading /></main>;
  const unassigned = roster.filter((r) => !r.squad).length;

  return (
    <main>
      <h2>Admin</h2>
      <ErrorLine error={error} />
      {note && <p className="ok">{note}</p>}

      <DayOne current={ctx.startDate} onSave={(d) => run(() => setStartDate(d), `Day 1 is ${formatDate(d)}.`)} />

      <h3>Squads</h3>
      {active.length === 0 && <p className="muted">No squads yet. Pick "New squad" next to a man below.</p>}
      <div className="squad-cards">
        {active.map((s) => {
          const men = roster.filter((r) => r.squad === s.letter);
          const n = men.length;
          return (
            <div key={s.letter} className="card" style={{ margin: 0 }}>
              <b className="name"><SquadDot color={s.color} />{squadLabel(s.letter, s.name, s.emoji)}</b>
              <div className="small muted">Squad {s.letter} · {n} of 5 men · {n >= 5 ? 'full' : n >= 3 ? 'live' : 'forming'}</div>
              <label className="field small" style={{ margin: '8px 0 0' }}><span>Captain</span>
                <select value={s.captain ?? ''} onChange={(e) => run(() => setCaptain(s.letter, e.target.value || null), 'Captain set.')}>
                  <option value="">None yet</option>
                  {men.map((m) => <option key={m.userId} value={m.userId}>{m.name}</option>)}
                </select>
              </label>
              <div className="field small" style={{ margin: '10px 0 0' }} role="group" aria-label={`Color for Squad ${s.letter}`}>
                <span className="small muted">Color</span>
                <div className="swatches">
                  {SQUAD_COLORS.map((c) => (
                    <button key={c.key} type="button" className="swatch" style={{ background: c.hex, color: c.ink }} aria-label={c.label} aria-pressed={s.color === c.key}
                      onClick={() => run(async () => { await setSquadColor(s.letter, c.key); refreshSquadColors(); }, `Squad ${s.letter} is ${c.label.toLowerCase()}.`)}>
                      {s.color === c.key ? '✓' : ''}
                    </button>
                  ))}
                  <button type="button" className="swatch none" aria-label="No color" aria-pressed={!s.color}
                    onClick={() => run(async () => { await setSquadColor(s.letter, null); refreshSquadColors(); }, `Squad ${s.letter} has no color.`)}>×</button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <h3>All men ({roster.length})</h3>
      <p className="small">{roster.filter((r) => paid.has(r.userId)).length} of {roster.length} paid. Mark each man paid once his $100 shows up in PayPal.</p>
      {unassigned > 0 && <div className="card warn">{unassigned} {unassigned === 1 ? 'man needs' : 'men need'} a squad.</div>}
      <div className="scroll-x">
        <table className="admin-table">
          <thead>
            <tr><th>Name</th><th>Squad</th><th>Email</th><th>Age</th><th>Lbs</th><th>BF%</th><th>Hits</th><th>Misses</th><th>Pts</th><th>Status</th></tr>
          </thead>
          <tbody>
            {roster.map((r) => (
              <tr key={r.userId}>
                <td>
                  <div className="who">
                    <Avatar name={r.name} color={r.squad ? colorOf.get(r.squad) : null} photo={pics.get(r.userId)} size={32} />
                    <div>
                      <b>{r.name}</b>{r.isCaptain && ' (Captain)'}{r.isAdmin && ' (Admin)'}<div className="small muted">{r.church}</div>
                      <div className="small">
                        <span className={goals.get(r.userId) ? '' : 'muted'}>{goals.get(r.userId) ? targetText(goals.get(r.userId)!.goalType, goals.get(r.userId)!.goalTarget) : 'No goal'}</span>
                        <div><button type="button" className="linkbtn small" style={{ minHeight: 32, padding: 0 }} onClick={() => setFixing(r)}>
                          {goals.get(r.userId) ? 'Fix goal' : 'Set goal'}</button></div>
                      </div>
                      <div style={{ marginTop: 4 }}>
                  <button type="button" className={`pill paid-toggle${paid.has(r.userId) ? ' on' : ''}`} aria-pressed={paid.has(r.userId)}
                    onClick={() => (paid.has(r.userId) ? window.confirm(`Mark ${r.name} as not paid?`) : true)
                      && run(() => setPaid(r.userId, !paid.has(r.userId)), paid.has(r.userId) ? `${r.name} marked not paid.` : `${r.name} marked paid.`)}>
                    {paid.has(r.userId) ? 'Paid ✓' : 'Mark paid'}</button>
                      </div>
                      {pics.get(r.userId)?.includes('/avatars/') && (
                        <button type="button" className="linkbtn small" style={{ minHeight: 32, padding: 0 }}
                          onClick={() => window.confirm(`Remove ${r.name}'s photo?`) && run(() => removePhoto(r.userId, versionOf(pics.get(r.userId)!)), 'Photo removed.')}>
                          Remove photo
                        </button>
                      )}
                    </div>
                  </div>
                </td>
                <td>
                  <select value={r.squad ?? ''} aria-label={`Squad for ${r.name}`}
                    onChange={(e) => {
                      const v = e.target.value;
                      run(() => assignSquad(r.userId, v === '' ? null : v), v === 'NEW' ? 'New squad created.' : 'Moved.');
                    }}>
                    <option value="">No squad</option>
                    {active.map((s) => {
                      const full = (counts.get(s.letter) ?? 0) >= 5 && r.squad !== s.letter;
                      return <option key={s.letter} value={s.letter} disabled={full}>Squad {s.letter}{s.name ? ` (${s.name})` : ''}{full ? ', full' : ''}</option>;
                    })}
                    {nextLetter && <option value="NEW">New squad ({nextLetter})</option>}
                  </select>
                </td>
                <td className="small">{r.email}</td>
                <td>{r.age ?? ''}</td>
                <td>{r.weight ?? ''}</td>
                <td>{r.bodyFat ?? ''}</td>
                <td>{r.hits}</td>
                <td>{r.misses}</td>
                <td>{r.points}</td>
                <td>{r.outOfTheMoney ? <span className="pill out">Out</span> : <span className="pill">On track</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {fixing && (
        <AdminGoalSheet name={fixing.name} current={goals.get(fixing.userId) ?? null} onClose={() => setFixing(null)}
          onSave={async (type, target, baseline) => {
            await adminSetGoal(fixing.userId, type, target, baseline);
            setNote(`${fixing.name}'s goal saved.`);
            await load();
          }} />
      )}
      <button className="btn secondary" style={{ marginTop: 12 }} onClick={async () => {
        const emails = roster.map((r) => r.email).filter(Boolean).join(', ');
        await navigator.clipboard.writeText(emails);
        setNote(`Copied ${roster.filter((r) => r.email).length} emails.`);
      }}>Copy all emails</button>

      <Admins isOwner={ctx.isOwner} />
    </main>
  );
}

function DayOne({ current, onSave }: { current: string | null; onSave: (d: string) => void }) {
  const [date, setDate] = useState(current ?? '');
  return (
    <div className="card">
      <label className="field" style={{ marginTop: 0 }}><span>Day 1</span>
        <div className="row">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button className="btn small" disabled={!date || date === current} onClick={() => onSave(date)}>Save</button>
        </div>
      </label>
      {!current && <p className="helper">The challenge doesn't open to the men until Day 1 is set.</p>}
    </div>
  );
}

function Admins({ isOwner }: { isOwner: boolean }) {
  const [list, setList] = useState<AdminEntry[] | null>(null);
  const [email, setEmail] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = () => listAdmins().then(setList).catch((e) => setError((e as Error).message));
  useEffect(() => { load(); }, []);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      load();
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await run(() => addAdmin(email.trim()))) setEmail('');
  }

  async function remove(a: AdminEntry) {
    const what = a.pending ? `Cancel the invite for ${a.email}?` : `Remove ${a.email} as an admin?`;
    if (window.confirm(what)) await run(() => removeAdmin(a.email));
  }

  return (
    <>
      <h3>Admins</h3>
      <ErrorLine error={error} />
      {!list ? <Loading /> : (
        <div className="card">
          {list.map((a) => editing === a.email ? (
            <ChangeAdmin key={a.email} entry={a} onCancel={() => setEditing(null)}
              onSave={async (next) => { if (await run(() => changeAdmin(a.email, next))) setEditing(null); }} />
          ) : (
            <div key={a.email} className="spread" style={{ padding: '6px 0', gap: 8 }}>
              <span style={{ overflowWrap: 'anywhere' }}>
                {a.email} {a.isOwner && <span className="pill gold">Super admin</span>} {a.pending && <span className="pill">Invited</span>}
              </span>
              {isOwner && !a.isOwner && (
                <span className="row" style={{ gap: 14 }}>
                  <button className="linkbtn" onClick={() => setEditing(a.email)}>Change</button>
                  <button className="linkbtn" onClick={() => remove(a)}>Remove</button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
      {isOwner && (
        <form onSubmit={add} className="row">
          <input type="email" placeholder="New admin's email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn small" disabled={!email.trim()}>Add</button>
        </form>
      )}
      {isOwner && <p className="helper">If they haven't signed in yet, they become an admin the first time they do. Change swaps in a new email, for a typo or a new person.</p>}
    </>
  );
}

function ChangeAdmin({ entry, onSave, onCancel }: { entry: AdminEntry; onSave: (email: string) => void; onCancel: () => void }) {
  const [next, setNext] = useState(entry.email);
  const changed = next.trim() !== '' && next.trim().toLowerCase() !== entry.email;
  return (
    <form className="row" style={{ padding: '6px 0', flexWrap: 'wrap' }}
      onSubmit={(e) => { e.preventDefault(); if (changed) onSave(next.trim()); }}>
      <input type="email" aria-label={`New email for ${entry.email}`} value={next} autoFocus
        onChange={(e) => setNext(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
      <button className="btn small" disabled={!changed}>Save</button>
      <button type="button" className="linkbtn" onClick={onCancel}>Cancel</button>
    </form>
  );
}

/** The version number in a photo URL (.../<user>/<version>.jpg). */
function versionOf(url: string): number | null {
  const m = url.match(/\/(\d+)\.jpg/);
  return m ? Number(m[1]) : null;
}
