// Who is signed in, for any page (the list of scenes, or a scene): finds the learner, lines
// this browser's progress up with their account, and signs out. Pages only show the result.

import { currentIdentity, SessionExpiredError, signIn, signOut, type Identity } from './auth';
import { endSync, startSync } from './sync';

export type Session =
  | { state: 'signed-out' }
  /** The sign-in ran out; what this browser holds merges in after signing in again. */
  | { state: 'expired' }
  /** `synced` is false if the account couldn't be read: progress stays on this device. */
  | { state: 'signed-in'; identity: Identity; synced: boolean };

export interface SessionEvents {
  /** The learner is known; their progress is still on its way. */
  onIdentity?(identity: Identity): void;
  /** The sign-in ran out later in the visit, while changes were going up. */
  onExpiredLater(): void;
}

export async function openSession(events: SessionEvents): Promise<Session> {
  const identity = await currentIdentity().catch(() => null);
  if (!identity) return { state: 'signed-out' };
  events.onIdentity?.(identity);
  try {
    await startSync(identity, events.onExpiredLater);
    return { state: 'signed-in', identity, synced: true };
  } catch (error) {
    if (error instanceof SessionExpiredError) return { state: 'expired' };
    return { state: 'signed-in', identity, synced: false };
  }
}

export { signIn };

/** Pending changes go up first, then this browser forgets the learner and Logto signs out. */
export async function signOutNow(): Promise<void> {
  await endSync();
  await signOut();
}

// Google's four-colour "G", which its sign-in branding rules ask for on a Google button.
export const GOOGLE_MARK =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
      '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
      '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
      '</svg>',
  );
