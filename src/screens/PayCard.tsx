import { useEffect, useState } from 'react';
import { COPY } from '../content/copy';
import { PAY_URL } from '../content/program';
import { myPayment } from '../lib/api';

/** Until an admin marks him paid: how to pay the $100. After: a one-line receipt. */
export function PayCard() {
  const [paid, setPaid] = useState<string | null | undefined>(undefined);
  useEffect(() => { myPayment().then(setPaid).catch(() => setPaid(undefined)); }, []);
  const t = COPY.pay;
  if (paid === undefined) return null;
  if (paid) return <p className="pay-ok"><span aria-hidden>✓</span> {t.paid}</p>;
  return (
    <section className="card pay-card">
      <h3>{t.heading}</h3>
      <p>{t.body}</p>
      <p className="small muted">{t.rule}</p>
      <a className="btn" href={PAY_URL} target="_blank" rel="noopener noreferrer">{t.button}</a>
    </section>
  );
}
