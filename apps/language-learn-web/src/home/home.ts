// The front page: every scene as a card, plus sign-in. Plain DOM and no three.js, so it opens
// fast; a scene's 3D code is fetched only once one is opened.

import type { Identity } from '../auth';
import { SCENES, scenePath, type SceneEntry } from '../scenes/catalog';
import { GOOGLE_MARK, openSession, signIn, signOutNow } from '../session';
import { dueCards, savedNative, saveNative } from '../store';
import { h, icon } from '../ui/dom';
import { createNativePicker } from '../ui/nativePicker';

export function showHome(root: HTMLElement, notice?: string): void {
  document.title = 'lingo · Learn English in little 3D scenes';
  // The list scrolls; scene pages keep the page fixed under the canvas.
  document.documentElement.classList.add('is-page');

  const account = h('div', { class: 'home__account' });
  const signInBox = h(
    'div',
    { class: 'home__signin', hidden: true },
    h('p', { class: 'home__signin-text' }, 'Sign in first: your progress, cards and character are saved to your account, so you can carry on from any device.'),
    h('div', { class: 'home__signin-buttons' },
      h('button', { class: 'btn btn--primary', onclick: () => void signIn() }, 'Sign in / sign up with email'),
      h(
        'button',
        { class: 'btn btn--secondary start__google', onclick: () => void signIn('google') },
        h('img', { src: GOOGLE_MARK, alt: '', width: '18', height: '18' }),
        'Continue with Google',
      ),
    ),
  );
  const status = h('p', { class: 'home__status', role: 'status' });
  // Right after signing in, the first thing asked: word cards give meanings in it. Changed
  // later from the character menu in any scene.
  const langPicker = createNativePicker("What's your native language?", (lang) => {
    saveNative(lang);
    langPicker.show(lang);
    langBox.hidden = true;
  });
  const langBox = h(
    'div',
    { class: 'home__lang', hidden: true },
    langPicker.element,
    h('p', { class: 'home__lang-note' }, 'Word cards show meanings in your language. You can change it later from the menu at the top left of any scene.'),
  );

  root.append(
    h(
      'div',
      { class: 'home' },
      h(
        'header',
        { class: 'home__bar' },
        h('a', { class: 'logo', href: '/' }, h('span', { class: 'logo__mark', 'aria-hidden': 'true' }, 'L'), h('span', { class: 'logo__text' }, 'lingo')),
        account,
      ),
      h(
        'main',
        { class: 'home__main' },
        h(
          'section',
          { class: 'home__hero' },
          h('h1', { class: 'home__title' }, 'Learn English in ', h('mark', {}, 'little 3D scenes')),
          h('p', { class: 'home__sub' }, 'Walk into small scenes. Tap anything to hear its English name, get things done by talking to people in English, and save the words you like as cards.'),
          signInBox,
          langBox,
          status,
        ),
        h(
          'section',
          { class: 'home__scenes', 'aria-label': 'Scenes' },
          h('h2', { class: 'home__heading' }, 'Scenes', h('span', { class: 'home__count' }, String(SCENES.length))),
          h('div', { class: 'scene-grid' }, ...SCENES.map(sceneCard)),
        ),
      ),
    ),
  );

  if (notice) status.textContent = notice;
  void (async () => {
    const session = await openSession({
      onExpiredLater: () => undefined,
    });
    if (session.state === 'signed-in') {
      showAccount(account, session.identity);
      // The account may have brought a language from another device.
      langBox.hidden = savedNative() !== null;
      void showOnline(session.identity);
      const due = dueCards().length;
      if (!notice && due > 0) status.textContent = `${due === 1 ? '1 word card is' : `${due} word cards are`} ready to review: open any scene and tap “Cards” at the top right.`;
      return;
    }
    signInBox.hidden = false;
    if (session.state === 'expired') status.textContent = 'Your sign-in expired. Please sign in again; progress on this device will be added to your account.';
  })();
}

function showAccount(account: HTMLElement, identity: Identity): void {
  account.replaceChildren(
    h('span', { class: 'home__email' }, identity.email ?? 'Signed in'),
    h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void signOutNow() }, 'Sign out'),
  );
}

/** Each card's "N online", filled in once signed in (the game server only answers learners). */
const onlineBadges = new Map<string, HTMLElement>();

async function showOnline(identity: Identity): Promise<void> {
  try {
    // Fetched only now: the list itself stays light.
    const { onlineCounts } = await import('../multiplayer/connection');
    const counts = await onlineCounts(identity.id);
    for (const [scene, badge] of onlineBadges) {
      const count = counts[scene] ?? 0;
      badge.textContent = `${count} online`;
      badge.hidden = count === 0;
    }
  } catch {
    // The server can't be reached: the cards just don't say.
  }
}

function sceneCard(entry: SceneEntry): HTMLElement {
  const [from, to] = entry.cover;
  const online = h('span', { class: 'scene-card__online' });
  online.hidden = true;
  onlineBadges.set(`${entry.lang}/${entry.id}`, online);
  return h(
    'a',
    { class: 'scene-card', href: scenePath(entry) },
    h('div', { class: 'scene-card__cover', style: `background: linear-gradient(135deg, ${from}, ${to})` }, h('span', { class: 'scene-card__en', lang: 'en' }, entry.title)),
    h(
      'div',
      { class: 'scene-card__body' },
      h('h3', { class: 'scene-card__title' }, entry.subtitle, online),
      h('p', { class: 'scene-card__blurb' }, entry.blurb),
      h('span', { class: 'scene-card__go' }, 'Go in', icon('arrow')),
    ),
  );
}
