import { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  configured, loadContext, myCheckins, myProfile, supabase,
  type Context, type Profile, type StoredCheckin,
} from './lib/api';
import { Admin } from './screens/Admin';
import { Captain } from './screens/Captain';
import { Join } from './screens/Join';
import { Me } from './screens/Me';
import { SignIn } from './screens/SignIn';
import { Squad } from './screens/Squad';
import { Today } from './screens/Today';
import { ErrorLine, Header, Loading } from './ui';

type Tab = 'today' | 'squad' | 'me' | 'captain' | 'admin' | 'join';

export function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [ctx, setCtx] = useState<Context | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checkins, setCheckins] = useState<StoredCheckin[]>([]);
  const [tab, setTab] = useState<Tab>('today');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUser(data.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const c = await loadContext();
      setCtx(c);
      if (c.isMember) {
        const [p, ch] = await Promise.all([myProfile(user.id), myCheckins(user.id)]);
        setProfile(p);
        setCheckins(ch);
      }
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [user]);

  useEffect(() => {
    if (user) refresh();
    else { setCtx(null); setProfile(null); setCheckins([]); }
  }, [user, refresh]);

  // The day can roll over while the app is open: refresh when it comes back into view.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  if (!configured) {
    return <div className="app"><Header today="2000-01-01" startDate={null} />
      <main><h2>Almost there.</h2><p className="sub">This build isn't connected to its database yet. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.</p></main></div>;
  }
  if (user === undefined) return <div className="app"><Loading /></div>;
  if (user === null) return <div className="app"><Header today="2000-01-01" startDate={null} /><SignIn /></div>;
  if (!ctx) return <div className="app"><ErrorLine error={error} /><Loading /></div>;

  // A signed-in man without a member record sees only Join. Admins can run things without joining.
  if (!ctx.isMember && !ctx.isAdmin) {
    return (
      <div className="app">
        <Header today={ctx.today} startDate={ctx.startDate} />
        <Join defaultEmail={user.email ?? ''} onJoined={refresh} />
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = ctx.isMember
    ? [{ key: 'today', label: 'Today' }, { key: 'squad', label: 'Squad' }, { key: 'me', label: 'Me' }]
    : [{ key: 'join', label: 'Join' }];
  if (ctx.isCaptain && ctx.squad) tabs.push({ key: 'captain', label: 'Captain' });
  if (ctx.isAdmin) tabs.push({ key: 'admin', label: 'Admin' });
  const current = tabs.some((t) => t.key === tab) ? tab : tabs[0].key;

  return (
    <div className="app">
      <Header today={ctx.today} startDate={ctx.startDate} />
      <ErrorLine error={error} />
      {current === 'today' && (
        <Today today={ctx.today} startDate={ctx.startDate} timeZone={ctx.timeZone} checkins={checkins}
          onPosted={(c) => setCheckins((prev) => [...prev.filter((x) => x.date !== c.date), c])} />
      )}
      {current === 'squad' && <Squad ctx={ctx} userId={user.id} onSquadChanged={refresh} />}
      {current === 'me' && profile && (
        <Me userId={user.id} today={ctx.today} startDate={ctx.startDate} timeZone={ctx.timeZone} checkins={checkins}
          goal={profile.goal} onGoalSaved={(goal) => setProfile({ ...profile, goal })} />
      )}
      {current === 'captain' && <Captain ctx={ctx} />}
      {current === 'admin' && <Admin ctx={ctx} onChanged={refresh} />}
      {current === 'join' && <Join defaultEmail={user.email ?? ''} onJoined={refresh} />}
      <div className="tabs">
        <nav>
          {tabs.map((t) => (
            <button key={t.key} className={current === t.key ? 'active' : ''} aria-current={current === t.key ? 'page' : undefined}
              onClick={() => setTab(t.key)}>{t.label}</button>
          ))}
        </nav>
      </div>
    </div>
  );
}
