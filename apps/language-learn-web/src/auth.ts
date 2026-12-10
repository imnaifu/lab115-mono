// Sign-in through the shared lab115 account service (Logto at auth.lab115.com; see the root
// README, "Sign-in"). The village asks for an account before entering. The learner's progress is
// kept by lingo's own API (api.ts, sync.ts), which checks this sign-in's token with Logto. Logto's
// browser SDK keeps the tokens in this browser.

import LogtoClient, { LogtoClientError, LogtoRequestError, UserScope } from '@logto/browser';

const ENDPOINT = 'https://auth.lab115.com';
// Public by design: a single-page app has no secret. What protects it is the list of redirect
// URLs registered for this app in Logto.
const APP_ID = 'momww28r7essip20pdiba';
const CALLBACK_PATH = '/callback';

const client = new LogtoClient({
  endpoint: ENDPOINT,
  appId: APP_ID,
  // Email to show who is signed in; custom data is where the progress was kept before lingo had
  // its own API, read once to copy it over (sync.ts).
  scopes: [UserScope.Email, UserScope.CustomData],
});

export interface Identity {
  id: string;
  email: string | null;
}

/** Where to come back to after Logto's sign-in page (the scene, or the list of scenes). */
const RETURN_KEY = 'lingo.sign-in-return';

/** If Logto just sent the learner back here, finish signing in; then go back where they were. */
export async function completeSignIn(): Promise<void> {
  if (location.pathname !== CALLBACK_PATH) return;
  let back = '/';
  try {
    back = sessionStorage.getItem(RETURN_KEY) ?? '/';
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Storage blocked: back to the list of scenes.
  }
  try {
    if (await client.isSignInRedirected(location.href)) await client.handleSignInCallback(location.href);
  } finally {
    // Only a path on this site, never somewhere a crafted value could send the learner.
    history.replaceState(null, '', back.startsWith('/') && !back.startsWith('//') ? back : '/');
  }
}

/** Who is signed in, or null. Only reads this browser's tokens; no network unless one expired. */
export async function currentIdentity(): Promise<Identity | null> {
  if (!(await client.isAuthenticated())) return null;
  const claims = await client.getIdTokenClaims();
  return { id: claims.sub, email: typeof claims.email === 'string' ? claims.email : null };
}

/**
 * Off to Logto's sign-in page (email code, plus a Google button), or with `google` straight to
 * Google, skipping that page. `google` is the connector's target in Logto; if the connector is
 * ever switched off, Logto falls back to its own sign-in page.
 */
export function signIn(provider?: 'google'): Promise<void> {
  try {
    sessionStorage.setItem(RETURN_KEY, location.pathname);
  } catch {
    // Storage blocked: the learner lands on the list of scenes instead.
  }
  return client.signIn({
    redirectUri: `${location.origin}${CALLBACK_PATH}`,
    // The sign-in page and its emails in English, like the rest of the site, whatever
    // language the browser prefers.
    extraParams: { ui_locales: 'en' },
    ...(provider ? { directSignIn: { method: 'social' as const, target: provider } } : {}),
  });
}

export function signOut(): Promise<void> {
  return client.signOut(`${location.origin}/`);
}

/**
 * The account service turned this browser's sign-in away: it ran out (two weeks unused) or was
 * signed out elsewhere. This browser has forgotten it; the learner has to sign in again.
 */
export class SessionExpiredError extends Error {
  constructor() {
    super('Sign-in expired');
    this.name = 'SessionExpiredError';
  }
}

async function expire(): Promise<never> {
  // The SDK keeps refused tokens and would go on calling this browser signed in, so drop them.
  await client.clearAllTokens();
  throw new SessionExpiredError();
}

/** A server turned this sign-in's token away: forget the sign-in (throws SessionExpiredError). */
export function forgetSignIn(): Promise<never> {
  return expire();
}

async function accessToken(): Promise<string> {
  try {
    return await client.getAccessToken();
  } catch (error) {
    // A 4xx from Logto's token endpoint is a refusal (expired or revoked). Being offline,
    // rate-limited or a server error is not: the sign-in stays for the next try.
    const status = error instanceof LogtoRequestError ? error.cause?.status : undefined;
    const refused = status !== undefined && status >= 400 && status < 500 && status !== 429;
    const noRefreshToken = error instanceof LogtoClientError && error.code === 'not_authenticated';
    if (refused || noRefreshToken) await expire();
    throw error;
  }
}

/**
 * A token for lingo's servers (its API, and Nakama for multiplayer): they hand it to Logto to check
 * who this is (server/src/auth.ts, apps/survivors/nakama/modules/lingo.lua).
 */
export function serverToken(): Promise<string> {
  return accessToken();
}

// ── The learner's custom data (Logto's Account API) ──
// Where lingo kept progress before it had its own API: the "lingo" section of the account's
// custom data (an object shared by every lab115 site). Only read now, once, to copy it over.

export async function readSection(section: string): Promise<unknown> {
  const response = await fetch(`${ENDPOINT}/api/my-account`, {
    headers: { authorization: `Bearer ${await accessToken()}` },
  });
  // 401: the access token itself was refused (e.g. the account was signed out everywhere).
  if (response.status === 401) await expire();
  if (!response.ok) throw new Error(`Account API ${response.status}`);
  const account = (await response.json()) as { customData?: Record<string, unknown> };
  return account.customData?.[section];
}
