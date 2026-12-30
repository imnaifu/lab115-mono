// Keeping the ship in a lab115 account (Logto at auth.lab115.com, the sign-in all lab115 sites share).
// Playing never needs one. Signing in goes to Logto's page and comes back to /callback, where the game's
// server is told whose sign-in it was (server/src/account.ts); from then on this browser's own token does.
import { useEffect, useRef, useState } from 'react';
import type { State } from '../server/src/api-types.ts';
import { ApiError, forgetToken, link, messageOf, signOutHere } from './api.ts';
import { openBox } from './box.ts';
import { say, shipName, useLang } from './lang.ts';
import { track } from './track.ts';

const ENDPOINT = 'https://auth.lab115.com';
/** Public by design: what protects it is the list of addresses Logto may send people back to. */
const APP_ID = '0cacxps93d6q9kwua8puw';
const CALLBACK = '/callback';
/** Shown to whoever plays in this browser; the game's server never gets it. */
const EMAIL_KEY = 'shardbay-email';
const LATER_KEY = 'shardbay-save-later';
const DONE_KEY = 'shardbay-signed-in';

export const returning = location.pathname === CALLBACK;

// Loaded when it is needed: most visits never sign in.
const logto = async () => {
  const { default: LogtoClient, UserScope } = await import('@logto/browser');
  return new LogtoClient({ endpoint: ENDPOINT, appId: APP_ID, scopes: [UserScope.Email] });
};

async function leaveToSignIn(provider?: 'google'): Promise<void> {
  track('sign_in', { with: provider ?? 'email' });
  await (await logto()).signIn({
    redirectUri: location.origin + CALLBACK,
    extraParams: { ui_locales: say('zh-CN', 'en') },
    ...(provider && { directSignIn: { method: 'social' as const, target: provider } }),
  });
}

async function leaveAccount(): Promise<void> {
  const client = await logto();
  await signOutHere();
  forgetToken();
  localStorage.removeItem(EMAIL_KEY);
  // Out of the shared sign-in too, or the next one would go straight back to the same account.
  await client.signOut(`${location.origin}/`);
}

/** The two ways in. Email comes first: Google doesn't open in mainland China. */
function Ways() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = (provider?: 'google') => {
    setBusy(true);
    setError('');
    leaveToSignIn(provider).catch(() => { setBusy(false); setError(say('打不开登录页，请检查网络后再试', "Can't open the sign-in page. Check your connection and try again")); });
  };
  return (
    <div className="ways">
      <button className="tile light" disabled={busy} onClick={() => go()}>{say('用邮箱登录', 'Use email')}</button>
      <button className="tile" disabled={busy} onClick={() => go('google')}>{say('用 Google 登录', 'Use Google')}</button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

/** On the player's own page, until the ship is in an account. */
export const SaveShip = () => (
  <section className="save">
    <h2>{say('登录，保存进度', 'Sign in to keep your ship')}</h2>
    <p>{say('现在进度只在这个浏览器里。登录后换手机、清数据都能接着玩。', 'It lives only in this browser now. Signed in, you can carry on from any device.')}</p>
    <Ways />
  </section>
);

/** In the settings: who is signed in, and the way out. */
export function AccountLines({ state }: { state: State }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!state.me.signedIn) return <><p>{say('只存在这个浏览器里，清除浏览器数据会丢失。', "Kept only in this browser. Clearing the browser's data loses it.")}</p><Ways /></>;
  const out = () => {
    setBusy(true);
    setError('');
    leaveAccount().catch((problem) => { setBusy(false); setError(messageOf(problem)); });
  };
  return (
    <>
      <p>{say('已登录', 'Signed in')}{localStorage.getItem(EMAIL_KEY) && <> · {localStorage.getItem(EMAIL_KEY)}</>}</p>
      <p className="soft">{say('进度存在账号里。退出后这里会换成一条新船，再登录就回来。', 'Your ship is in your account. Signing out starts a new one here; signing in brings yours back.')}</p>
      <button className="tile" disabled={busy} onClick={out}>{say('退出登录', 'Sign out')}</button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

/** Said once, after the first trip: by then there is something to lose. */
export function SaveReminder({ state, onOpen }: { state: State; onOpen: () => void }) {
  const [later, setLater] = useState(() => localStorage.getItem(LATER_KEY) !== null);
  if (later || state.me.signedIn || state.me.trips < 1) return null;
  const close = () => { localStorage.setItem(LATER_KEY, '1'); setLater(true); };
  return (
    <aside className="guide">
      <p>{say('进度只在这个浏览器里，登录就不会丢。', 'Your ship lives only in this browser. Sign in to keep it.')}</p>
      <div><button onClick={() => { close(); onOpen(); }}>{say('去登录', 'Sign in')}</button><button onClick={close}>{say('以后再说', 'Later')}</button></div>
    </aside>
  );
}

/** After coming back, once: says what became of the ship. */
export function useSignedIn(tell: (text: string) => void): void {
  useEffect(() => {
    const done = sessionStorage.getItem(DONE_KEY);
    if (!done) return;
    sessionStorage.removeItem(DONE_KEY);
    track('signed_in', { result: done });
    tell(done === 'restored' ? say('已登录，你的船回来了', 'Signed in. Your ship is back') : say('已登录，进度存好了', 'Signed in. Your ship is saved'));
  }, [tell]);
}

const home = () => location.replace('/');

/** The whole page at /callback: finishes signing in, asks if two ships are in the way, then goes to the game. */
export function SignInReturn() {
  useLang();
  const box = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ name: string; trips: number; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const finish = async (token: string, leave: boolean) => {
    const linked = await link(token, leave);
    if (linked.result === 'choose') return setSaved({ ...linked, token });
    sessionStorage.setItem(DONE_KEY, linked.result);
    home();
  };
  const started = useRef(false);
  useEffect(() => {
    // The code in the address works once.
    if (started.current) return;
    started.current = true;
    void (async () => {
      const client = await logto();
      // Opened by hand, or given up on Logto's page.
      if (!(await client.isSignInRedirected(location.href)) || new URLSearchParams(location.search).has('error')) return home();
      await client.handleSignInCallback(location.href);
      const { email } = await client.getIdTokenClaims();
      if (email) localStorage.setItem(EMAIL_KEY, email);
      await finish(await client.getAccessToken(), false);
    })().catch((problem) => setError(problem instanceof ApiError ? messageOf(problem) : say('登录没成功，请再试一次', "Signing in didn't work. Please try again")));
  }, []);
  useEffect(() => { if (saved) openBox(box.current); }, [saved]);
  const stay = () => { localStorage.removeItem(EMAIL_KEY); home(); };
  const take = () => {
    setBusy(true);
    finish(saved!.token, true).catch((problem) => { box.current?.close(); setSaved(null); setError(messageOf(problem)); });
  };
  return (
    <>
      <main className="app splash">{error ? <><p>{error}</p><button className="main" onClick={home}>{say('回到游戏', 'Back to the game')}</button></> : <p>{say('正在登录…', 'Signing you in…')}</p>}</main>
      <dialog tabIndex={-1} ref={box} className="settings ask" aria-label={say('用哪条船', 'Which ship')} onCancel={(event) => event.preventDefault()}>
        {saved && <div>
          <h2>{say('账号里已经有一条船', 'Your account has a ship already')}</h2>
          <p>{say(`「${shipName(saved.name)}」，这个赛季飞了 ${saved.trips} 趟。换成它的话，这里现在的船就找不回来了，钱和货也不会合并。`, `${shipName(saved.name)}, ${saved.trips} trips this season. If you switch to it, the ship you have here now is gone for good; money and cargo don't add up.`)}</p>
          <button className="main" disabled={busy} onClick={take}>{say('换成账号里的船', 'Switch to it')}</button>
          <button className="main second" disabled={busy} onClick={stay}>{say('不登录，留着这条', 'Keep this one, signed out')}</button>
        </div>}
      </dialog>
    </>
  );
}
