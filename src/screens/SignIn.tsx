import { useEffect, useState } from 'react';
import { COPY } from '../content/copy';
import { googleEnabled, sendCode, signInWithGoogle, verifyCode } from '../lib/api';
import { ErrorLine, Logo } from '../ui';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = COPY.signIn;
  const [google, setGoogle] = useState(false);
  useEffect(() => { googleEnabled().then(setGoogle); }, []);

  async function withGoogle() {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle(); // leaves for Google, comes back signed in
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError('That email doesn\'t look right. Try again.');
    setBusy(true);
    try {
      await sendCode(email.trim().toLowerCase());
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await verifyCode(email.trim().toLowerCase(), code.trim());
    } catch {
      setError('That code didn\'t work. Check the newest email and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <section className="welcome">
      <Logo size={96} decorative />
      <h1>{COPY.brand}</h1>
      <div className="tag">{COPY.tagline}</div>
      <p className="pitch">{COPY.pitch}</p>
      <ul>{COPY.pillars.map((p) => <li key={p}>{p}</li>)}</ul>
    </section>
    <main>
      <h2>{t.heading}</h2>
      <p className="sub">{google ? t.introGoogle : t.intro}</p>
      {google && !sent && (
        <>
          <button type="button" className="btn google" onClick={withGoogle} disabled={busy}>
            <GoogleG /> Continue with Google
          </button>
          <div className="or"><span>or use any email</span></div>
        </>
      )}
      {!sent ? (
        <form onSubmit={send}>
          <label className="field">
            <span>{t.emailLabel}</span>
            <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <ErrorLine error={error} />
          <button className={`btn${google ? ' secondary' : ''}`} disabled={busy}>{t.send}</button>
        </form>
      ) : (
        <form onSubmit={verify}>
          <p className="muted">{t.sentTo(email.trim())}</p>
          <label className="field">
            <span>{t.codeLabel}</span>
            <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
          </label>
          <ErrorLine error={error} />
          <button className="btn" disabled={busy || code.length < 6}>{t.verify}</button>
          <button type="button" className="linkbtn" onClick={() => send()} disabled={busy}>{t.resend}</button>
          <button type="button" className="linkbtn" onClick={() => { setSent(false); setCode(''); }}>Use a different email</button>
        </form>
      )}
    </main>
    </>
  );
}

/** Google's "G" mark, as Google's sign-in branding guidelines ask for on this button. */
function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
