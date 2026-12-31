import { useEffect, useMemo, useState } from 'react';
import { COPY, NOTIFICATIONS } from '../content/copy';
import { HITS_TO_KEEP_100, REPS_TO_KEEP_100 } from '../content/program';
import { disablePush, enablePush, getMuted, photoUrl, pushState, setMuted, signOut, updateGoal, type Profile, type PushState, type StoredCheckin } from '../lib/api';
import { activeFuel, computeStats, dayNumber } from '../lib/rules';
import { GoalProgress, GoalSetup } from './Goal';
import { PayCard } from './PayCard';
import { Avatar, ErrorLine, Loading, useSquadColors } from '../ui';
import { PhotoSheet } from './PhotoSheet';
import { InstallCard } from './InstallCard';

interface Props {
  userId: string;
  today: string;
  startDate: string | null;
  timeZone: string;
  checkins: StoredCheckin[];
  profile: Profile;
  onProfile: (p: Profile) => void;
}

export function Me({ userId, today, startDate, timeZone, checkins, profile, onProfile }: Props) {
  const [settings, setSettings] = useState(false);
  const [editing, setEditing] = useState(false);
  const colors = useSquadColors();
  const color = profile.squad ? colors.get(profile.squad) ?? null : null;
  const photo = profile.photoV ? photoUrl(userId, profile.photoV) : profile.googlePhoto;
  const s = useMemo(() => computeStats(checkins, startDate, today, timeZone), [checkins, startDate, today, timeZone]);

  // His own progress across every discipline. Only he and the admins see this.
  const discipline = useMemo(() => {
    let fuelKept = 0, fuelPossible = 0, words = 0;
    for (const c of checkins) {
      const active = activeFuel(c.day);
      fuelPossible += active.length;
      fuelKept += active.filter((k) => c.fuel[k]).length;
      if (c.word) words++;
    }
    return { fuelKept, fuelPossible, words, posted: checkins.length };
  }, [checkins]);

  if (settings) return <Settings userId={userId} onBack={() => setSettings(false)} onEditPhoto={() => { setSettings(false); setEditing(true); }}
    photo={<Avatar name={profile.name} color={color} photo={photo} size={44} />} />;

  const status = s.outOfTheMoney ? COPY.me.out : s.hits >= HITS_TO_KEEP_100 ? COPY.me.kept : COPY.me.onTrack(HITS_TO_KEEP_100 - s.hits);

  return (
    <main>
      <div className="spread">
        <h2>Me</h2>
        <button className="btn secondary small" onClick={() => setSettings(true)}>Settings</button>
      </div>
      <div className="profile">
        <button type="button" className="avatar-edit" onClick={() => setEditing(true)} aria-label="Edit your photo">
          <Avatar name={profile.name} color={color} photo={photo} size={72} />
          <span className="edit-badge" aria-hidden><PencilIcon /></span>
        </button>
        <div className="profile-text">
          <b className="name">{profile.name}</b>
          <div className="small muted">{profile.church}{profile.squad ? ` · Squad ${profile.squad}` : ''}</div>
        </div>
      </div>
      {editing && (
        <PhotoSheet userId={userId} name={profile.name} color={color} photo={photo} photoV={profile.photoV}
          onClose={() => setEditing(false)} onDone={(v) => { onProfile({ ...profile, photoV: v }); setEditing(false); }} />
      )}
      <p className="callout" data-label={s.outOfTheMoney ? 'Heads up' : 'Your $100'}>{status}</p>

      <PayCard />

      {profile.goalType && profile.goalTarget
        ? <GoalProgress type={profile.goalType} target={profile.goalTarget} day={startDate ? dayNumber(today, startDate) : null} />
        : <GoalSetup onSaved={(goalType, goalTarget) => onProfile({ ...profile, goalType, goalTarget })} />}

      <div className="tiles">
        <div className="tile"><div className="big">{s.hits}<span className="small muted">/36</span></div><div className="lbl">hits</div></div>
        <div className="tile"><div className={`big${s.weekMissUsed ? ' used' : ''}`}>{s.weekMissUsed ? 'Used' : 'Open'}</div><div className="lbl">this week's miss</div></div>
        <div className="tile"><div className={`big${s.streak > 0 ? ' gold' : ''}`}>{s.streak}</div><div className="lbl">day streak</div></div>
        <div className="tile"><div className="big">{s.countedReps.toLocaleString()}<span className="small muted">/{REPS_TO_KEEP_100.toLocaleString()}</span></div><div className="lbl">reps that count</div></div>
      </div>

      <h3>42 days</h3>
      <div className="grid42" aria-label="Your 42 days">
        {s.grid.map((cell, i) => (
          <span key={i} className={cell === 'hit' || cell === 'today-hit' ? `hit${cell === 'today-hit' ? ' today' : ''}` : cell === 'miss' ? 'miss' : cell === 'today' ? 'today' : ''}
            title={`Day ${i + 1}: ${cell.replace('today-hit', 'today, hit')}`}>{i + 1}</span>
        ))}
      </div>
      <div className="legend" aria-hidden>
        <span><i style={{ background: 'var(--ink)' }} />Hit</span>
        <span><i style={{ background: 'var(--card)', boxShadow: 'inset 0 0 0 2px var(--danger)' }} />Missed</span>
        <span><i style={{ boxShadow: 'inset 0 0 0 2px var(--gold-light)' }} />Today</span>
        <span><i style={{ background: '#000', boxShadow: 'inset 0 0 0 1px #444' }} />Ahead</span>
      </div>

      <h3>Every discipline</h3>
      <div className="card kv">
        <div className="spread"><span>Check-ins posted</span><b>{discipline.posted}</b></div>
        <div className="spread"><span>Fuel rules kept</span><b>{discipline.fuelKept} of {discipline.fuelPossible}</b></div>
        <div className="spread"><span>Chapters read</span><b>{discipline.words}</b></div>
        <p className="helper">Only you and the admins see this. Your squad sees your total points.</p>
      </div>

      <GoalEditor userId={userId} goal={profile.goal} onSaved={(goal) => onProfile({ ...profile, goal })} />
    </main>
  );
}

function GoalEditor({ userId, goal, onSaved }: { userId: string; goal: string | null; onSaved: (g: string) => void }) {
  const [value, setValue] = useState(goal ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await updateGoal(userId, value);
      onSaved(value.trim());
      setMsg('Saved.');
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <form onSubmit={save}>
      <label className="field"><span>Stretch goal</span>
        <div className="row">
          <input type="text" maxLength={80} value={value} onChange={(e) => { setValue(e.target.value); setMsg(null); }} />
          <button className="btn small">Save</button>
        </div>
      </label>
      {msg && <p className="ok">{msg}</p>}
      <ErrorLine error={error} />
    </form>
  );
}

function Settings({ userId, onBack, onEditPhoto, photo }: { userId: string; onBack: () => void; onEditPhoto: () => void; photo: React.ReactNode }) {
  const [muted, setMutedState] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { getMuted(userId).then(setMutedState).catch((e) => setError((e as Error).message)); }, [userId]);

  async function toggle(key: string) {
    if (!muted) return;
    const next = muted.includes(key) ? muted.filter((k) => k !== key) : [...muted, key];
    setMutedState(next);
    try {
      await setMuted(userId, next);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <main>
      <div className="spread"><h2>Settings</h2><button className="linkbtn" onClick={onBack}>Back</button></div>
      <h3>Your photo</h3>
      <button type="button" className="toggle" onClick={onEditPhoto}>
        {photo}
        <span className="label">Edit photo</span>
        <span className="tag" aria-hidden>›</span>
      </button>
      <h3>Notifications</h3>
      <PushSwitch userId={userId} />
      <p className="sub small">Mute anything except the last call.</p>
      <ErrorLine error={error} />
      {!muted ? <Loading /> : NOTIFICATIONS.map((n) => {
        const on = n.locked || !muted.includes(n.key);
        return (
          <button key={n.key} type="button" className={`toggle${on ? ' on' : ''}`} aria-pressed={on} disabled={n.locked}
            onClick={() => toggle(n.key)}>
            <span className="box" aria-hidden>{on ? '✓' : ''}</span>
            <span className="label">{n.label}<div className="small muted" style={{ fontWeight: 400 }}>{n.detail}</div></span>
            <span className="tag">{n.locked ? 'Always on' : on ? 'On' : 'Muted'}</span>
          </button>
        );
      })}

      <h3>On your Home Screen</h3>
      <InstallCard />

      <button className="btn secondary" style={{ marginTop: 24 }} onClick={() => signOut()}>Sign out</button>
    </main>
  );
}

const PUSH_COPY: Record<PushState, string> = {
  on: 'Notifications are on for this phone.',
  off: 'Turn on notifications so the reminders reach your phone. Until then, they come by email.',
  blocked: 'Notifications are blocked for The 42. Turn them on in your phone\'s settings. Until then, reminders come by email.',
  'install-first': 'Add The 42 to your Home Screen first (see below), then open it from there to turn on notifications. Until then, reminders come by email.',
  unsupported: 'This browser can\'t do notifications. Reminders come by email.',
};

function PushSwitch({ userId }: { userId: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')); }, []);

  async function flip() {
    setBusy(true);
    setError(null);
    try {
      setState(state === 'on' ? await disablePush() : await enablePush(userId));
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  if (!state) return <Loading />;
  return (
    <div className="card small">
      <p style={{ marginTop: 0 }}>{PUSH_COPY[state]}</p>
      {(state === 'on' || state === 'off') && (
        <button type="button" className={`btn small${state === 'on' ? ' secondary' : ''}`} disabled={busy} onClick={flip}>
          {state === 'on' ? 'Turn off on this phone' : 'Turn on notifications'}
        </button>
      )}
      <ErrorLine error={error} />
    </div>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden>
      <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
