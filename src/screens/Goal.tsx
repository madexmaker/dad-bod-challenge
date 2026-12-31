import { useEffect, useState } from 'react';
import {
  GOALS, chipText, gainOf, gainText, goalDef, mmss, parseMile, targetText, testWeekFor, valueText, type GoalType,
} from '../content/goals';
import { logGoalTest, myGoalTests, setGoal, type GoalTest, type SquadGoalRow } from '../lib/api';
import { ErrorLine } from '../ui';

export interface GoalDraft { type: GoalType | null; baseline: string; target: string }
export const emptyGoal: GoalDraft = { type: null, baseline: '', target: '' };

/** Reads a typed result for a goal: pounds, push-ups, or a mile time. */
export function parseValue(type: GoalType, text: string): number | null {
  if (type === 'mile') return parseMile(text);
  const n = Number(text.trim());
  if (!text.trim() || !Number.isFinite(n)) return null;
  return type === 'pushups' ? (Number.isInteger(n) ? n : null) : n;
}

/** Checks a goal before it is saved. Returns an error, or the numbers. */
export function checkGoal(g: GoalDraft, weight?: string): { error: string } | { type: GoalType; baseline: number; target: number } {
  if (!g.type) return { error: 'Pick your goal. It decides your $100.' };
  const def = goalDef(g.type);
  const baseline = parseValue(g.type, g.type === 'weight' && weight !== undefined ? weight : g.baseline);
  if (baseline == null) return { error: g.type === 'mile' ? 'Day 0 mile time like 10:30.' : `Enter your ${def.baselineLabel.toLowerCase()}.` };
  if (g.type === 'pushups' && (baseline < 0 || baseline > 500)) return { error: 'Max push-ups between 0 and 500.' };
  if (g.type === 'mile' && (baseline < 240 || baseline > 3600)) return { error: 'Mile time between 4:00 and 60:00.' };
  const target = g.type === 'mile' ? parseMile(g.target) : Number(g.target);
  if (target == null || !Number.isFinite(target) || target < def.floor) {
    return { error: `Aim higher: at least ${g.type === 'mile' ? '1:00 faster' : g.type === 'weight' ? '6 lb' : '10 more push-ups'}.` };
  }
  if (g.type === 'pushups' && !Number.isInteger(target)) return { error: 'Whole push-ups only.' };
  if (g.type === 'mile' && baseline - target < 240) return { error: 'That would be a mile under 4 minutes.' };
  return { type: g.type, baseline, target };
}

/** Pick a goal, Day 0 result and target. On the join form the weight comes from the weight field. */
export function GoalFields({ value, onChange, weightFromForm }: { value: GoalDraft; onChange: (g: GoalDraft) => void; weightFromForm?: boolean }) {
  const def = value.type ? goalDef(value.type) : null;
  return (
    <div className="goal-fields">
      <div className="goal-pick" role="radiogroup" aria-label="Your $100 goal">
        {GOALS.map((g) => (
          <button key={g.type} type="button" role="radio" aria-checked={value.type === g.type}
            className={`goal-option${value.type === g.type ? ' on' : ''}`}
            onClick={() => onChange({ type: g.type, baseline: value.type === g.type ? value.baseline : '', target: g.type === 'mile' ? mmss(g.suggested) : String(g.suggested) })}>
            <b>{g.title}</b>
            <span>{g.test}</span>
          </button>
        ))}
      </div>
      {def && (
        <div className="row">
          {!(def.type === 'weight' && weightFromForm) && (
            <label className="field" style={{ flex: 1 }}><span>{def.baselineLabel}</span>
              <input type={def.type === 'mile' ? 'text' : 'number'} inputMode={def.type === 'mile' ? 'numeric' : 'decimal'}
                placeholder={def.type === 'mile' ? '10:30' : ''} value={value.baseline}
                onChange={(e) => onChange({ ...value, baseline: e.target.value })} /></label>
          )}
          <label className="field" style={{ flex: 1 }}><span>{def.type === 'mile' ? 'Faster by (m:ss)' : def.targetLabel}</span>
            <input type={def.type === 'mile' ? 'text' : 'number'} inputMode={def.type === 'mile' ? 'numeric' : 'decimal'}
              value={value.target} onChange={(e) => onChange({ ...value, target: e.target.value })} /></label>
        </div>
      )}
      {def && <p className="helper">{GOAL_HELP[def.type]}</p>}
    </div>
  );
}

const GOAL_HELP: Record<GoalType, string> = {
  weight: 'At least 6 lb. 1 to 2 lb a week is strong and healthy. Your squad sees pounds lost, never your weight.',
  pushups: 'At least 10 more than Day 0. Max push-ups in one set, chest to fist, no rest.',
  mile: 'At least 1:00 faster. Run, walk, or both. Same route every test.',
};

/** For a man already in, before Day 1: set the goal from Me. */
export function GoalSetup({ onSaved }: { onSaved: (type: GoalType, target: number) => void }) {
  const [g, setG] = useState<GoalDraft>(emptyGoal);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    const c = checkGoal(g);
    if ('error' in c) { setError(c.error); return; }
    setBusy(true); setError(null);
    try { await setGoal(c.type, c.target, c.baseline); onSaved(c.type, c.target); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <section className="card goal-card">
      <h3>Your $100 goal</h3>
      <p className="small">Pick one before Day 1. Hit it and keep the miss rules, and your $100 comes back.</p>
      <GoalFields value={g} onChange={setG} />
      <ErrorLine error={error} />
      <button className="btn" onClick={save} disabled={busy}>Lock in my goal</button>
    </section>
  );
}

/** His goal and every test so far. On Sundays (and Day 42) he logs a result here. */
export function GoalProgress({ type, target, day, compact }: { type: GoalType; target: number; day: number | null; compact?: boolean }) {
  const [tests, setTests] = useState<GoalTest[] | null>(null);
  const [entry, setEntry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { myGoalTests().then(setTests).catch((e) => setError((e as Error).message)); }, []);

  const def = goalDef(type);
  const week = day == null ? null : testWeekFor(day);
  const base = tests?.find((t) => t.week === 0);
  const latest = tests?.filter((t) => t.week > 0).at(-1);
  const final = tests?.find((t) => t.week === 6);
  const thisWeek = week == null ? undefined : tests?.find((t) => t.week === week);
  const gain = base && latest ? gainOf(type, base.value, latest.value) : 0;
  const pct = Math.max(0, Math.min(100, (gain / target) * 100));
  const canLog = week != null && !(week === 6 && final?.confirmed);

  async function log() {
    const v = parseValue(type, entry);
    if (v == null) { setError(type === 'mile' ? 'Mile time like 9:45.' : 'Enter a number.'); return; }
    setBusy(true); setError(null);
    try { await logGoalTest(v); setTests(await myGoalTests()); setEntry(''); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <section className={`card goal-card${compact ? ' compact' : ''}`}>
      <div className="spread"><h3>{week === 6 ? 'Final test' : week != null ? `Week ${week} test` : 'Your $100 goal'}</h3><span className="pill">{targetText(type, target)}</span></div>
      {base && (
        <>
          <div className="goal-now">
            <b>{latest ? gainText(type, gain) : '0'}</b>
            <span className="muted small">{latest ? `of ${type === 'weight' ? `${target} lb` : type === 'pushups' ? `+${target}` : mmss(target)}` : `Day 0: ${valueText(type, base.value)}`}</span>
          </div>
          <div className="goal-bar" aria-hidden><i style={{ width: `${pct}%` }} /></div>
        </>
      )}
      {!compact && tests && tests.length > 1 && (
        <ol className="goal-weeks">
          {tests.map((t) => (
            <li key={t.week}><span>{t.week === 0 ? 'Day 0' : t.week === 6 ? 'Day 42' : `Week ${t.week}`}</span>
              <b>{valueText(type, t.value)}</b>
              <span className="muted">{t.week === 0 ? '' : gainText(type, gainOf(type, base!.value, t.value))}{t.week === 6 ? (t.confirmed ? ' · confirmed' : ' · waiting on captain') : ''}</span></li>
          ))}
        </ol>
      )}
      {canLog && (
        <>
          <p className="small">{def.test}. {week === 6 ? 'Your captain confirms it, and it goes on the final leaderboard.' : 'Only your squad sees how you\'re moving.'}</p>
          <div className="row goal-entry">
            <input type={type === 'mile' ? 'text' : 'number'} inputMode={type === 'mile' ? 'numeric' : 'decimal'}
              placeholder={thisWeek ? valueText(type, thisWeek.value) : type === 'mile' ? '9:45' : type === 'weight' ? 'lbs' : 'push-ups'}
              value={entry} onChange={(e) => setEntry(e.target.value)} aria-label={def.test} />
            <button className="btn small" onClick={log} disabled={busy}>{thisWeek ? 'Update' : 'Log it'}</button>
          </div>
        </>
      )}
      <ErrorLine error={error} />
    </section>
  );
}

/** The squad's goal tests, week by week. Weight shows as pounds lost. Captains confirm Day 42 results here. */
export function SquadGoalTable({ rows, names, me, captainOf, onConfirm }: {
  rows: SquadGoalRow[]; names: Map<string, string>; me: string; captainOf?: boolean; onConfirm?: (userId: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const men = [...new Set(rows.map((r) => r.userId))];
  if (men.length === 0) return null;
  return (
    <div className="goal-table">
      {men.map((id) => {
        const mine = rows.filter((r) => r.userId === id);
        const first = mine[0];
        const latest = mine.filter((r) => r.week > 0).at(-1);
        const final = mine.find((r) => r.week === 6);
        const pct = latest ? Math.max(0, Math.min(100, (latest.gain / first.goalTarget) * 100)) : 0;
        return (
          <div key={id} className={`goal-row${id === me ? ' me' : ''}`}>
            <div className="spread">
              <b className="name">{names.get(id) ?? 'Man'}</b>
              <span className="small muted">{targetText(first.goalType, first.goalTarget)}</span>
            </div>
            <div className="goal-bar" aria-hidden><i style={{ width: `${pct}%` }} /></div>
            <div className="goal-chips">
              {[1, 2, 3, 4, 5, 6].map((w) => {
                const r = mine.find((x) => x.week === w);
                return <span key={w} className={`goal-chip${r ? ' on' : ''}${w === 6 ? ' final' : ''}`}>
                  <i>{w === 6 ? 'Final' : `W${w}`}</i>{r ? chipText(r.goalType, r.gain) : '·'}</span>;
              })}
            </div>
            {final && captainOf && onConfirm && id !== me && (
              final.confirmed
                ? <p className="small muted">Final confirmed.</p>
                : <button className="btn small" disabled={busy === id} onClick={async () => {
                    setBusy(id); setError(null);
                    try { await onConfirm(id); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
                  }}>Confirm {final.value != null ? valueText(final.goalType, final.value) : gainText(final.goalType, final.gain)}</button>
            )}
          </div>
        );
      })}
      <ErrorLine error={error} />
    </div>
  );
}

/** Admins fix a man's goal any time: type, Day 0 number and target. */
export function AdminGoalSheet({ name, current, onClose, onSave }: {
  name: string;
  current: { goalType: GoalType; goalTarget: number; baseline: number | null } | null;
  onClose: () => void;
  onSave: (type: GoalType, target: number, baseline: number) => Promise<void>;
}) {
  const [g, setG] = useState<GoalDraft>(current ? {
    type: current.goalType,
    baseline: current.baseline == null ? '' : current.goalType === 'mile' ? mmss(current.baseline) : String(current.baseline),
    target: current.goalType === 'mile' ? mmss(current.goalTarget) : String(current.goalTarget),
  } : emptyGoal);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save() {
    const c = checkGoal(g);
    if ('error' in c) { setError(c.error); return; }
    setBusy(true); setError(null);
    try { await onSave(c.type, c.target, c.baseline); onClose(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Fix ${name}'s goal`}>
        <h3 style={{ marginTop: 0 }}>{name}'s goal</h3>
        <p className="small muted">{current ? `Now: ${targetText(current.goalType, current.goalTarget)}${current.baseline != null ? `, Day 0 ${valueText(current.goalType, current.baseline)}` : ''}.` : 'No goal set yet.'} Weekly results he's already logged stay.</p>
        <GoalFields value={g} onChange={setG} />
        <ErrorLine error={error} />
        <div className="row" style={{ gap: 10 }}>
          <button className="btn" onClick={save} disabled={busy}>Save goal</button>
          <button className="btn secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
