import type { ReactNode } from 'react';
import { COPY } from './content/copy';
import { RULE_LINE } from './content/program';
import { challengePhase, weekNumber } from './lib/rules';

export function squadLabel(letter: string | null, name?: string | null, emoji?: string | null): string {
  if (!letter) return 'No squad';
  const base = name ? name : `Squad ${letter}`;
  return emoji ? `${emoji} ${base}` : base;
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

export function Header({ today, startDate }: { today: string; startDate: string | null }) {
  const phase = challengePhase(today, startDate);
  let dayText = 'Day 1 is coming';
  let week = 0;
  if (phase.kind === 'before') dayText = `${phase.daysUntil} ${phase.daysUntil === 1 ? 'day' : 'days'} until Day 1`;
  if (phase.kind === 'active') {
    dayText = `Day ${phase.day} of 42`;
    week = weekNumber(phase.day);
  }
  if (phase.kind === 'done') {
    dayText = 'Done';
    week = 7;
  }
  return (
    <header className="header">
      <div className="brand">
        <h1><Logo size={30} decorative /> {COPY.brand}</h1>
        <span className="tagline">{COPY.tagline}</span>
      </div>
      <div className="day">{dayText}</div>
      <div className="weeks" aria-label={week ? `Week ${Math.min(week, 6)} of 6` : 'Not started'}>
        {[1, 2, 3, 4, 5, 6].map((w) => (
          <span key={w} className={w < week ? 'done' : w === week ? 'now' : ''} />
        ))}
      </div>
      <div className="rule">{RULE_LINE}</div>
    </header>
  );
}

export function Toggle(props: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; tag?: string }) {
  return (
    <button
      type="button"
      className={`toggle${props.on ? ' on' : ''}`}
      aria-pressed={props.on}
      onClick={() => props.onChange(!props.on)}
    >
      <span className="box" aria-hidden>{props.on ? '✓' : ''}</span>
      <span className="label">{props.label}</span>
      {props.tag && <span className="tag">{props.tag}</span>}
    </button>
  );
}

export function ErrorLine({ error }: { error: string | null }) {
  return error ? <p className="error" role="alert">{error}</p> : null;
}

export function Loading() {
  return <div className="loading">{COPY.loading}</div>;
}

/** The 42's mark. Swap public/logo.svg for the real logo when it's ready. */
export function Logo({ size, decorative }: { size: number; decorative?: boolean }) {
  return <img className="logo" src="/logo.svg" width={size} height={size} alt={decorative ? '' : 'The 42'} />;
}

/** Opening screen: shown while the app starts up. */
export function Splash({ leaving }: { leaving?: boolean }) {
  return (
    <div className={`splash${leaving ? ' leaving' : ''}`} role="status" aria-label="The 42 is opening">
      <Logo size={132} decorative />
      <div className="splash-name">{COPY.brand}</div>
      <div className="splash-tag">{COPY.tagline}</div>
    </div>
  );
}
