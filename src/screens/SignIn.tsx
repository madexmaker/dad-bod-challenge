import { useState } from 'react';
import { COPY } from '../content/copy';
import { sendCode, verifyCode } from '../lib/api';
import { ErrorLine, Logo } from '../ui';

export function SignIn() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = COPY.signIn;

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
      <p className="sub">{t.intro}</p>
      {!sent ? (
        <form onSubmit={send}>
          <label className="field">
            <span>{t.emailLabel}</span>
            <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <ErrorLine error={error} />
          <button className="btn" disabled={busy}>{t.send}</button>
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
