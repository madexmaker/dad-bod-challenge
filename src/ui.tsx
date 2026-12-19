import { useEffect, useState, type ReactNode } from 'react';
import { onPhotos, onSquadColors, photos, squadColors } from './lib/api';
import { COPY } from './content/copy';
import { challengePhase } from './lib/rules';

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

/** Logo and name on the left, something short on the right. Every screen starts with it. */
export function TopBar({ right, gold }: { right?: ReactNode; gold?: boolean }) {
  return (
    <div className="topbar">
      <h1 className="brand"><Logo size={22} decorative /> {COPY.brand}</h1>
      {right && <span className={`topbar-right${gold ? ' gold' : ''}`}>{right}</span>}
    </div>
  );
}

export function Header({ today, startDate }: { today: string; startDate: string | null }) {
  const phase = challengePhase(today, startDate);
  let dayText = 'Day 1 is coming';
  if (phase.kind === 'before') dayText = `${phase.daysUntil} ${phase.daysUntil === 1 ? 'day' : 'days'} to Day 1`;
  if (phase.kind === 'active') dayText = `Day ${phase.day} of 42`;
  if (phase.kind === 'done') dayText = 'All 42 done';
  return <header className="header"><TopBar right={dayText} gold={phase.kind === 'active'} /></header>;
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

/** The palette admins pick squad colors from: rugged, muted, readable on near-black.
 * `ink` is the initials color, picked per swatch for contrast. */
export const SQUAD_COLORS: { key: string; label: string; hex: string; ink: string }[] = [
  { key: 'ember', label: 'Ember', hex: '#ec6537', ink: '#0a0a0a' },
  { key: 'rust', label: 'Rust', hex: '#a8523a', ink: '#f2f2f2' },
  { key: 'brass', label: 'Brass', hex: '#af9719', ink: '#0a0a0a' },
  { key: 'olive', label: 'Olive', hex: '#7f8a63', ink: '#0a0a0a' },
  { key: 'forest', label: 'Forest', hex: '#5a7350', ink: '#f2f2f2' },
  { key: 'slate', label: 'Slate', hex: '#677d8a', ink: '#0a0a0a' },
  { key: 'navy', label: 'Navy', hex: '#4d6886', ink: '#f2f2f2' },
  { key: 'steel', label: 'Steel', hex: '#9e9e9e', ink: '#0a0a0a' },
];
const BY_KEY = Object.fromEntries(SQUAD_COLORS.map((c) => [c.key, c]));
export const colorHex = (key: string | null | undefined): string | null => (key ? BY_KEY[key]?.hex ?? null : null);

/** Squad letter to color key, kept fresh when an admin changes one. */
export function useSquadColors(): Map<string, string> {
  const [map, setMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let live = true;
    const load = () => squadColors().then((m) => live && setMap(m));
    load();
    const off = onSquadColors(load);
    return () => { live = false; off(); };
  }, []);
  return map;
}

/** Man's user id to photo URL, kept fresh when someone uploads or removes one. */
export function usePhotos(): Map<string, string> {
  const [map, setMap] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let live = true;
    const load = () => photos().then((m) => live && setMap(m));
    load();
    const off = onPhotos(load);
    return () => { live = false; off(); };
  }, []);
  return map;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = [...parts[0]][0] ?? '';
  const last = parts.length > 1 ? [...parts[parts.length - 1]][0] ?? '' : '';
  return (first + last).toUpperCase();
}

/** A man's picture: his photo, or a circle with his initials in his squad's color. */
export function Avatar({ name, color, photo, size = 40 }: { name: string; color?: string | null; photo?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const c = color ? BY_KEY[color] : undefined;
  if (photo && !broken) {
    return <img className="avatar" src={photo} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)}
      style={{ width: size, height: size, boxShadow: c ? `0 0 0 2px ${c.hex}` : undefined }} />;
  }
  return (
    <span className="avatar" aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38), background: c?.hex ?? '#2e2e2e', color: c?.ink ?? '#f2f2f2' }}>
      {initials(name)}
    </span>
  );
}

/** A small dot in a squad's color, next to its name. */
export function SquadDot({ color }: { color?: string | null }) {
  const hex = colorHex(color);
  return hex ? <span className="squad-dot" aria-hidden style={{ background: hex }} /> : null;
}
