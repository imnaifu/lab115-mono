// Sign-in through the shared lab115 account service (Logto at auth.lab115.com; see the root
// README, "Sign-in"). The village asks for an account before entering, and keeps the learner's
// progress in it (sync.ts). Logto's browser SDK keeps the tokens in this browser.

import LogtoClient, { UserScope } from '@logto/browser';

const ENDPOINT = 'https://auth.lab115.com';
// Public by design: a single-page app has no secret. What protects it is the list of redirect
// URLs registered for this app in Logto.
const APP_ID = 'momww28r7essip20pdiba';
const CALLBACK_PATH = '/callback';

const client = new LogtoClient({
  endpoint: ENDPOINT,
  appId: APP_ID,
  // Email to show who is signed in; custom data is where the progress is kept.
  scopes: [UserScope.Email, UserScope.CustomData],
});

export interface Identity {
  id: string;
  email: string | null;
}

/** If Logto just sent the learner back here, finish signing in; then tidy the address bar. */
export async function completeSignIn(): Promise<void> {
  if (location.pathname !== CALLBACK_PATH) return;
  try {
    if (await client.isSignInRedirected(location.href)) await client.handleSignInCallback(location.href);
  } finally {
    history.replaceState(null, '', '/');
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
  return client.signIn({
    redirectUri: `${location.origin}${CALLBACK_PATH}`,
    ...(provider ? { directSignIn: { method: 'social' as const, target: provider } } : {}),
  });
}

export function signOut(): Promise<void> {
  return client.signOut(`${location.origin}/`);
}

// ── The learner's custom data (Logto's Account API) ──
// One object per account, shared by every lab115 site, so each site keeps to its own section.
// A write replaces the whole object, so a write is "read it, change our section, send it all".

type CustomData = Record<string, unknown>;

// The last token and custom data seen, for the final write as the page goes away, when there
// is no time to ask the server first.
let lastToken: string | null = null;
let lastCustomData: CustomData = {};

async function myAccount(method: 'GET' | 'PATCH', body?: unknown, keepalive = false): Promise<CustomData> {
  lastToken = await client.getAccessToken();
  return send(lastToken, method, body, keepalive);
}

async function send(token: string, method: 'GET' | 'PATCH', body: unknown, keepalive: boolean): Promise<CustomData> {
  const response = await fetch(`${ENDPOINT}/api/my-account`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    keepalive,
  });
  if (!response.ok) throw new Error(`Account API ${method} ${response.status}`);
  const account = (await response.json()) as { customData?: CustomData };
  lastCustomData = account.customData ?? {};
  return lastCustomData;
}

export async function readSection(section: string): Promise<unknown> {
  return (await myAccount('GET'))[section];
}

export async function writeSection(section: string, value: unknown): Promise<void> {
  const customData = await myAccount('GET');
  await myAccount('PATCH', { customData: { ...customData, [section]: value } });
}

/**
 * Last-moment write while the page is being hidden or closed: no round trip first, so it uses
 * the custom data and token from the last call, and `keepalive` lets it finish after the page.
 */
export function writeSectionNow(section: string, value: unknown): void {
  if (!lastToken) return;
  void send(lastToken, 'PATCH', { customData: { ...lastCustomData, [section]: value } }, true).catch(() => undefined);
}
