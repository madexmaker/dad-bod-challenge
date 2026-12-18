import { useEffect, useState } from 'react';
import { installMode, isIos, onInstallChange, promptInstall, type InstallMode } from '../lib/install';

// Safari's Share icon: a box with an arrow pointing up.
function ShareIcon() {
  return (
    <svg width="20" height="24" viewBox="0 0 20 24" aria-label="Share" role="img" style={{ verticalAlign: '-5px', margin: '0 2px' }}>
      <path d="M10 1v14M5.5 5.5 10 1l4.5 4.5M6 9H3v13h14V9h-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PlusBoxIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden style={{ verticalAlign: '-4px', margin: '0 2px' }}>
      <rect x="1.5" y="1.5" width="17" height="17" rx="4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M10 6v8M6 10h8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const DISMISSED = 'the42.installNudgeDismissed';

/** One-time card on Today. Gone once installed or after "Got it". */
export function InstallNudge() {
  const [mode, setMode] = useState<InstallMode>(installMode);
  const [hidden, setHidden] = useState(() => {
    try { return localStorage.getItem(DISMISSED) === '1'; } catch { return false; }
  });
  useEffect(() => onInstallChange(() => setMode(installMode())), []);
  if (hidden || mode === 'installed' || mode === 'other') return null;
  const dismiss = () => {
    try { localStorage.setItem(DISMISSED, '1'); } catch { /* private mode */ }
    setHidden(true);
  };
  return <InstallCard onDismiss={dismiss} />;
}

export function InstallCard({ onDismiss }: { onDismiss?: () => void } = {}) {
  const [mode, setMode] = useState<InstallMode>(installMode);
  const [declined, setDeclined] = useState(false);
  useEffect(() => onInstallChange(() => setMode(installMode())), []);

  if (mode === 'installed') {
    return <div className="card small"><b>The 42 is on your Home Screen.</b> You're set.</div>;
  }

  if (mode === 'button') {
    return (
      <div className="card small">
        <p style={{ marginTop: 0 }}>Put The 42 on your Home Screen. It opens like an app and gets your reminders.</p>
        <button type="button" className="btn" onClick={async () => setDeclined(!(await promptInstall()))}>
          Add The 42 to Home Screen
        </button>
        {declined && <p className="small muted" style={{ marginBottom: 0 }}>No problem. You can add it any time from Me, then Settings.</p>}
        {onDismiss && <GotIt onDismiss={onDismiss} />}
      </div>
    );
  }

  if (mode === 'ios') {
    const ipad = !/iPhone|iPod/.test(navigator.userAgent);
    return (
      <div className="card small">
        <p style={{ marginTop: 0 }}><b>Three taps and it's an app.</b> Apple doesn't let websites do this for you, so here's how:</p>
        <ol className="steps">
          <li>Tap <ShareIcon /> <b>Share</b> {ipad ? 'at the top right of Safari' : 'at the bottom of Safari'}.</li>
          <li>Scroll down and tap <PlusBoxIcon /> <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b>. Then open The 42 from your Home Screen.</li>
        </ol>
        <p className="small muted" style={{ marginBottom: 0 }}>Don't see Add to Home Screen? Open this page in Safari first.</p>
        {onDismiss && <GotIt onDismiss={onDismiss} />}
      </div>
    );
  }

  return (
    <div className="card small">
      <p style={{ margin: 0 }}>
        {isIos()
          ? 'Open this page in Safari, then use Share and Add to Home Screen.'
          : 'In Chrome, tap the menu, then Install app or Add to Home screen.'}
      </p>
    </div>
  );
}

function GotIt({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div style={{ textAlign: 'right' }}>
      <button type="button" className="linkbtn" onClick={onDismiss}>Got it. It's in Settings if I need it.</button>
    </div>
  );
}
