// Sends reminders, instant notices and the Sunday recap.
// Called every minute by pg_cron, so comments arrive within a minute (see supabase/setup/schedule.sql).
// The cron job sends a secret that lives only in Supabase Vault; notify_secret_ok() checks it.
//
// Function secrets:
//   RESEND_API_KEY      sending-only key, as a function secret or in Vault as resend_api_key.
//                       Until one of them is set, the function does nothing.
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY   optional. Without them, the function makes a pair on
//                       its first run and keeps it in Vault (notify_store_vapid).
//   APP_URL             optional; defaults to https://dad-bod-challenge.madexmaker.com
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
import { EMAIL_FROM, EMAIL_REPLY_TO } from '../_shared/email.ts';
import { deliver, type Email, type Outgoing, type PushSub } from '../_shared/notify-core.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });

// Push keys: function secrets if set, else the pair in Vault, else make one and store it.
// If anything goes wrong here, push is skipped and everything goes by email.
let pushReady = false;
async function loadPushKeys(): Promise<void> {
  if (pushReady) return;
  try {
    let pub = env('VAPID_PUBLIC_KEY');
    let priv = env('VAPID_PRIVATE_KEY');
    if (!pub || !priv) {
      const { data } = await db.rpc('notify_vapid');
      const row = (data as { public_key: string | null; private_key: string | null }[] | null)?.[0];
      pub = row?.public_key ?? '';
      priv = row?.private_key ?? '';
    }
    if (!pub || !priv) {
      const fresh = webpush.generateVAPIDKeys();
      const { data, error } = await db.rpc('notify_store_vapid', { p_public: fresh.publicKey, p_private: fresh.privateKey });
      if (error) throw error;
      const row = (data as { public_key: string; private_key: string }[])[0];
      pub = row.public_key;
      priv = row.private_key;
    }
    webpush.setVapidDetails(`mailto:${EMAIL_REPLY_TO}`, pub, priv);
    pushReady = true;
  } catch (e) {
    console.error('push keys', (e as Error).message);
  }
}

// Function secret first, then Vault. Read once per run.
let resendKey = '';
async function loadResendKey(): Promise<string> {
  if (env('RESEND_API_KEY')) return env('RESEND_API_KEY');
  const { data } = await db.rpc('notify_resend_key');
  return typeof data === 'string' ? data.trim() : '';
}

async function sendEmail(m: Email): Promise<boolean> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: EMAIL_FROM, reply_to: EMAIL_REPLY_TO, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
  });
  if (!res.ok) console.error('resend', res.status, await res.text());
  return res.ok;
}

Deno.serve(async (req) => {
  const { data: ok } = await db.rpc('notify_secret_ok', { p_secret: req.headers.get('x-notify-secret') ?? '' });
  if (ok !== true) return new Response('Forbidden', { status: 403 });
  // Don't claim anything we can't send.
  resendKey = await loadResendKey();
  if (!resendKey) return new Response(JSON.stringify({ waiting: 'RESEND_API_KEY' }), { status: 503 });

  await loadPushKeys();

  const { data, error } = await db.rpc('claim_notifications');
  if (error) {
    console.error('claim', error);
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }
  const items = (data ?? []) as Outgoing[];

  const summary = await deliver(items, {
    async subsFor(userId) {
      if (!pushReady) return [];
      const { data } = await db.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
      return (data ?? []) as PushSub[];
    },
    async sendPush(sub, payload) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payload, { TTL: 3600 });
        return 'ok';
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) return 'gone';
        console.error('push', code, (e as Error).message);
        return 'error';
      }
    },
    async removeSub(id) {
      await db.from('push_subscriptions').delete().eq('id', id);
    },
    sendEmail,
  }, env('APP_URL') || 'https://dad-bod-challenge.madexmaker.com');

  // Once an hour is plenty for housekeeping.
  if (new Date().getMinutes() === 0) await db.rpc('prune_notification_queue');

  return new Response(JSON.stringify({ claimed: items.length, ...summary }), { headers: { 'Content-Type': 'application/json' } });
});
