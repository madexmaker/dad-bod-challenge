import { useState } from 'react';
import { COPY } from '../content/copy';
import { join, setGoal } from '../lib/api';
import { checkGoal, emptyGoal, GoalFields, type GoalDraft } from './Goal';
import { ErrorLine } from '../ui';

interface Props {
  defaultEmail: string;
  defaultName?: string;
  onJoined: () => void;
}

/** Validates the sign-up form. Returns an encouraging error, or null. */
export function validateJoin(f: {
  name: string; email: string; church: string; age: string; weight: string; bodyFat: string; goal: string; commit: boolean;
}): string | null {
  if (!f.name.trim() || f.name.trim().length > 40) return 'Tell us what the men call you (up to 40 characters).';
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) return 'We need a real email for challenge updates.';
  if (!f.church.trim() || f.church.trim().length > 60) return 'Which church are you with? Up to 60 characters.';
  const age = Number(f.age);
  if (!Number.isInteger(age) || age < 18 || age > 99) return 'Age as a whole number, 18 to 99.';
  const weight = Number(f.weight);
  if (!f.weight || !Number.isFinite(weight) || weight < 80 || weight > 600) return 'Starting weight in pounds, please.';
  if (f.bodyFat.trim()) {
    const bf = Number(f.bodyFat);
    if (!Number.isFinite(bf) || bf < 3 || bf > 70) return 'Body fat between 3 and 70 percent, or leave it blank.';
  }
  if (f.goal.length > 80) return 'Keep your stretch goal to 80 characters.';
  if (!f.commit) return 'Flip the switch when you\'re in.';
  return null;
}

export function Join({ defaultEmail, defaultName = '', onJoined }: Props) {
  const [f, setF] = useState({ name: defaultName.slice(0, 40), email: defaultEmail, church: '', age: '', weight: '', bodyFat: '', goal: '', commit: false });
  const [goal, setGoalDraft] = useState<GoalDraft>(emptyGoal);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = COPY.join;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const g = checkGoal(goal, f.weight);
    const problem = validateJoin(f) ?? ('error' in g ? g.error : null);
    setError(problem);
    if (problem || 'error' in g) return;
    setBusy(true);
    try {
      await join({
        name: f.name.trim(), email: f.email.trim(), church: f.church.trim(), age: Number(f.age),
        weight: Number(f.weight), bodyFat: f.bodyFat.trim() ? Number(f.bodyFat) : null, goal: f.goal.trim(),
      });
      await setGoal(g.type, g.target, g.baseline);
      onJoined();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h2>{t.heading}</h2>
      <p>{t.intro}</p>
      <p className="sub">{t.subIntro}</p>
      <form onSubmit={submit} noValidate>
        <label className="field"><span>What do the men call you?</span>
          <input type="text" maxLength={40} autoComplete="nickname" value={f.name} onChange={set('name')} /></label>
        <label className="field"><span>Email, for challenge updates</span>
          <input type="email" autoComplete="email" value={f.email} onChange={set('email')} /></label>
        <label className="field"><span>Your church</span>
          <input type="text" maxLength={60} value={f.church} onChange={set('church')} /></label>
        <div className="row">
          <label className="field" style={{ flex: 1 }}><span>Age</span>
            <input type="number" inputMode="numeric" min={18} max={99} value={f.age} onChange={set('age')} /></label>
          <label className="field" style={{ flex: 1 }}><span>Starting weight (lbs)</span>
            <input type="number" inputMode="decimal" min={80} max={600} value={f.weight} onChange={set('weight')} /></label>
        </div>
        <label className="field"><span>Body fat % <span className="muted small">(optional)</span></span>
          <input type="number" inputMode="decimal" min={3} max={70} value={f.bodyFat} onChange={set('bodyFat')} /></label>
        <p className="helper">{t.privacy}</p>
        <h3>Your $100 goal</h3>
        <p className="small">{t.baselineIntro}</p>
        <GoalFields value={goal} onChange={setGoalDraft} weightFromForm />
        <label className="field"><span>Name your stretch goal <span className="muted small">(optional)</span></span>
          <input type="text" maxLength={80} value={f.goal} onChange={set('goal')} />
          <p className="helper">{t.goalHelper}</p></label>
        <label className="toggle" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={f.commit} onChange={set('commit')} style={{ width: 24, height: 24 }} />
          <span className="label">{t.commit}</span>
        </label>
        <ErrorLine error={error} />
        <button className="btn" disabled={busy}>{t.button}</button>
      </form>
    </main>
  );
}
