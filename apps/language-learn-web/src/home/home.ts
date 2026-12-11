// The front page: a little railway station (src/lobby) fills the screen, with the learner's
// character on the platform. On the right hangs the station's departures board: each scene is a
// train to take, with how many of its words the learner has found. Their ticket, under the
// character, has their name and numbers and opens their word cards. Signing in and setting up
// (language, which character, English name) happen on a paper notice pinned to the board. The page
// itself is plain DOM and shows at once over a sky-coloured background; three.js and the station
// load behind it and fade in (and are then already loaded when a scene opens).

import type { Identity } from '../auth';
import { AVATARS, DEFAULT_AVATAR, getAvatar, type AvatarId } from '../data/avatars';
import type { Lobby } from '../lobby/lobby';
import { setTranslations } from '../data/native';
import { SCENES, scenePath, type SceneEntry } from '../scenes/catalog';
import { GOOGLE_MARK, openSession, signIn, signOutNow } from '../session';
import { allCards, hasSetUp, onStoreChange, saveAvatar, savedAvatar, savedName, savedNative, saveNative, seenAmong, taskCount } from '../store';
import { h, icon } from '../ui/dom';
import { createMusicChoices } from '../ui/musicChoices';
import { createNameField } from '../ui/nameField';
import { createNativePicker } from '../ui/nativePicker';
import type { WordBook } from '../ui/wordBook';

type PortraitKind = 'face';

function sceneKey(entry: SceneEntry): string {
  return `${entry.lang}/${entry.id}`;
}

export function showHome(root: HTMLElement, notice?: string): void {
  document.title = 'lingo · Learn English in little 3D scenes';
  // The list scrolls; scene pages keep the page fixed under the canvas.
  document.documentElement.classList.add('is-page');

  let signedIn = false;
  /** Scene → its word ids, once loaded (for "Found 12 / 41"). */
  const sceneWords = new Map<string, string[]>();
  /** Scene → its task ids, loaded with the words (for "Tasks 2 / 6"). */
  const sceneTasks = new Map<string, string[]>();
  /** The characters' pictures, once three.js has drawn them. */
  let portraits: Map<AvatarId, Record<PortraitKind, string>> | null = null;
  let wordBook: WordBook | null = null;
  let lobby: Lobby | null = null;

  const stage = h('div', { class: 'station3d', 'aria-hidden': 'true' });
  const account = h('div', { class: 'home__account' });
  // Under the character: their ticket with name, numbers, word cards (once signed in and set up).
  const me = h('aside', { class: 'lobby__me', 'aria-label': 'You', hidden: true });
  // The board's face: the departures, with a notice pinned on for signing in or setting up.
  const panel = h('div', { class: 'lobby__panel' }, h('p', { class: 'board__waiting' }, 'Checking your sign-in…'));
  // The frame round it, hung by two rods from the platform canopy (off screen, above).
  const board = h('section', { class: 'lobby__board' }, panel);
  const status = h('p', { class: 'home__status board__status', role: 'status' });
  const rows = SCENES.map((entry, index) => sceneRow(entry, index));
  const clock = h('span', { class: 'board__clock' });
  const scenes = h(
    'div',
    { class: 'board__departures' },
    h('h2', { class: 'board__title' }, 'Departures', clock),
    status,
    h('div', { class: 'board__rows' }, ...rows.map((row) => row.element)),
  );
  // The board's clock, like a real one: the learner's own time.
  const showTime = () => {
    clock.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  };
  showTime();
  window.setInterval(showTime, 15_000);
  const page = h(
    'div',
    { class: 'home home--station' },
    stage,
    h(
      'header',
      { class: 'home__bar' },
      h('a', { class: 'logo', href: '/' }, h('span', { class: 'logo__mark', 'aria-hidden': 'true' }, 'L'), h('span', { class: 'logo__text' }, 'lingo')),
      account,
    ),
    h('main', { class: 'home__main lobby' }, me, board),
  );
  root.append(page);

  /** The character on the platform: the saved one (the default till one is picked) and name. */
  const syncLobby = () => {
    lobby?.setAvatar(getAvatar(savedAvatar())?.id ?? DEFAULT_AVATAR);
    lobby?.setName(signedIn ? savedName() : null);
  };

  /** An <img> of a character, filled in once the pictures are drawn (empty and invisible till then). */
  const portraitImage = (id: AvatarId, kind: PortraitKind, className: string): HTMLImageElement =>
    h('img', { class: className, alt: '', 'data-avatar-pic': id, 'data-kind': kind, src: portraits?.get(id)?.[kind] });

  const fillPortraits = () => {
    if (!portraits) return;
    for (const image of page.querySelectorAll<HTMLImageElement>('img[data-avatar-pic]')) {
      const picture = portraits.get(image.dataset.avatarPic as AvatarId);
      if (picture) image.src = picture[image.dataset.kind as PortraitKind];
    }
  };

  // ── Numbers that change as progress comes in ──
  const foundTotal = h('dd', {}, '–');
  const cardTotal = h('dd', {}, '0');
  const refresh = () => {
    syncLobby();
    let found = 0;
    for (const row of rows) {
      const ids = sceneWords.get(row.key);
      if (!signedIn || !ids) continue;
      const count = seenAmong(row.key, ids);
      found += count;
      const tasks = sceneTasks.get(row.key) ?? [];
      row.showProgress(count, ids.length, tasks.filter((taskId) => taskCount(row.key, taskId) > 0).length, tasks.length);
    }
    if (sceneWords.size === SCENES.length) foundTotal.textContent = String(found);
    cardTotal.textContent = String(allCards().length);
  };
  onStoreChange(refresh);

  // ── The panel: signed out, setting up, or the scenes ──
  const showSignedOut = (expired: boolean) => {
    me.hidden = true;
    panel.replaceChildren(
      h(
        'div',
        { class: 'board__notice' },
        h('h1', { class: 'home__title' }, 'Learn English in ', h('mark', {}, 'little 3D scenes')),
        h('p', { class: 'home__sub' }, 'Walk into small scenes. Tap anything to hear its English name, get things done by talking to people in English, and save the words you like as cards.'),
        h(
          'div',
          { class: 'home__signin' },
          h(
            'p',
            { class: 'home__signin-text' },
            expired
              ? 'Your sign-in expired. Please sign in again; progress on this device will be added to your account.'
              : 'Sign in first: your progress, cards and character are saved to your account, so you can carry on from any device.',
          ),
          h(
            'div',
            { class: 'home__signin-buttons' },
            h('button', { class: 'btn btn--primary', onclick: () => void signIn() }, 'Sign in / sign up with email'),
            // Secondary: Google doesn't open in mainland China, so email stays the main way in.
            h(
              'button',
              { class: 'btn btn--secondary start__google', onclick: () => void signIn('google') },
              h('img', { src: GOOGLE_MARK, alt: '', width: '18', height: '18' }),
              'Continue with Google',
            ),
          ),
        ),
      ),
      scenes,
    );
  };

  /** Pick language, character and name: on the first visit (`first`), or to change them later. */
  const showSetup = (first: boolean) => {
    const langPicker = createNativePicker("What's your native language?", (lang) => {
      saveNative(lang);
      update();
    });
    const items = AVATARS.map((avatar) =>
      h(
        'button',
        { class: 'picker__item', role: 'radio', 'aria-label': avatar.name, 'data-avatar': avatar.id, onclick: () => { saveAvatar(avatar.id); update(); } },
        portraitImage(avatar.id, 'face', 'picker__img'),
      ),
    );
    const nameField = createNameField('name-home', 'Your English name');
    const done = h('button', {
      class: 'btn btn--primary btn--block',
      onclick: () => {
        if (savedNative() === null || !getAvatar(savedAvatar())) return;
        // A name is asked for here: it shows above the learner's character, to them and to others.
        if (!nameField.commit(true)) return;
        showLearner();
        refresh();
      },
    });
    const update = () => {
      syncLobby();
      const lang = savedNative();
      const avatar = getAvatar(savedAvatar());
      langPicker.show(lang);
      for (const item of items) item.setAttribute('aria-checked', String(item.dataset.avatar === avatar?.id));
      done.disabled = lang === null || !avatar;
      done.textContent = lang === null ? 'Pick your language first' : !avatar ? 'Pick a character first' : first ? "Let's go" : 'Done';
    };
    update();
    me.hidden = true;
    panel.replaceChildren(
      h(
        'div',
        { class: 'board__notice' },
        h('h1', { class: 'lobby__title' }, first ? 'Welcome! Who are you?' : 'Your character'),
        h('p', { class: 'lobby__muted', hidden: !first }, 'Pick your language, the character you walk around as, and an English name. Other people in a scene see your character with your name above it.'),
        langPicker.element,
        h('p', { class: 'lobby__muted' }, 'Word cards show meanings in your language.'),
        h('p', { class: 'start__label' }, 'Pick a character'),
        h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'Pick a character' }, ...items),
        nameField.element,
        done,
      ),
    );
    panel.scrollTop = 0;
  };

  /** The learner: their ticket under the character, the departures on the board. */
  const showLearner = () => {
    const avatar = getAvatar(savedAvatar());
    if (!avatar) return showSetup(true);
    panel.replaceChildren(scenes);
    me.hidden = false;
    me.replaceChildren(
      h(
        'div',
        { class: 'ticket' },
        h('span', { class: 'ticket__stub', 'aria-hidden': 'true' }, 'Admit one'),
        h(
          'div',
          { class: 'ticket__body' },
          h(
            'div',
            { class: 'ticket__head' },
            h('span', { class: 'ticket__label' }, 'Passenger'),
            h('button', { class: 'btn btn--ghost btn--sm lobby__change', onclick: () => showSetup(false) }, 'Edit profile'),
          ),
          h('div', { class: 'lobby__who' }, h('h1', { class: 'lobby__name' }, savedName() ?? 'Traveller')),
          h(
            'dl',
            { class: 'lobby__stats' },
            h('div', { class: 'lobby__stat' }, h('dt', { class: 'ticket__label' }, 'Words found'), foundTotal),
            h('div', { class: 'lobby__stat' }, h('dt', { class: 'ticket__label' }, 'Word cards'), cardTotal),
          ),
          h('button', { class: 'btn btn--secondary btn--block', onclick: () => void openWordBook() }, icon('cards'), 'Open my word cards'),
          h('div', { class: 'ticket__music' }, h('span', { class: 'ticket__label' }, 'Music'), createMusicChoices()),
        ),
      ),
    );
  };

  /** The word book, with every scene's meanings in the learner's language loaded first (older
   *  cards don't carry their own). */
  const openWordBook = async () => {
    const lang = savedNative();
    const [{ WordBook }] = await Promise.all([
      import('../ui/wordBook'),
      lang
        ? Promise.all(SCENES.map(async (entry) => setTranslations(lang, await (await entry.content()).translations[lang]()))).catch(() => undefined)
        : undefined,
    ]);
    if (!wordBook) {
      wordBook = new WordBook(refresh);
      page.append(wordBook.element);
    }
    wordBook.open();
  };

  if (notice) status.textContent = notice;
  // The station: three.js is the big download, so it comes in behind the page. The pickers'
  // pictures are drawn once it is here. Without WebGL the page stays on its plain sky.
  void Promise.all([import('../lobby/lobby'), import('../world/blocky').then(({ loadCharacters }) => loadCharacters())])
    .then(([{ startLobby }]) => {
      lobby = startLobby(stage, getAvatar(savedAvatar())?.id ?? DEFAULT_AVATAR);
      syncLobby();
      return import('../world/thumbs');
    })
    .then(({ renderAvatarPortraits }) => {
      portraits = renderAvatarPortraits(320);
      fillPortraits();
    })
    .catch(() => undefined);
  void (async () => {
    const session = await openSession({ onExpiredLater: () => undefined });
    if (session.state !== 'signed-in') {
      showSignedOut(session.state === 'expired');
      return;
    }
    signedIn = true;
    showAccount(account, session.identity);
    if (!session.synced && !notice) status.textContent = "Couldn't load your progress from your account. This time it's kept on this device.";
    if (hasSetUp()) showLearner();
    else showSetup(true);
    refresh();
    // Each scene's word list (small; no 3D), for the counts.
    void Promise.all(
      SCENES.map(async (entry) => {
        const content = await entry.content();
        sceneWords.set(sceneKey(entry), content.words.map((word) => word.id));
        sceneTasks.set(sceneKey(entry), content.tasks.map((task) => task.id));
      }),
    )
      .then(refresh)
      .catch(() => undefined);
    void showOnline(session.identity);
  })();
}

function showAccount(account: HTMLElement, identity: Identity): void {
  account.replaceChildren(
    h('span', { class: 'home__email' }, identity.email ?? 'Signed in'),
    h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void signOutNow() }, 'Sign out'),
  );
}

/** Each departure's "N online", filled in once signed in (the game server only answers learners). */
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
    // The server can't be reached: the board just doesn't say.
  }
}

interface SceneRow {
  key: string;
  element: HTMLElement;
  showProgress(found: number, total: number, tasksDone: number, taskTotal: number): void;
}

/** A scene on the departures board: its platform number, where it goes, how far the learner has
 *  got there. `index` also staggers the rows' flip-in. */
function sceneRow(entry: SceneEntry, index: number): SceneRow {
  const key = sceneKey(entry);
  const online = h('span', { class: 'departure__online' });
  online.hidden = true;
  onlineBadges.set(key, online);
  const fill = h('span', { class: 'departure__bar-fill' });
  const count = h('span', {});
  const progress = h('span', { class: 'departure__progress', hidden: true }, h('span', { class: 'departure__bar' }, fill), count);
  const element = h(
    'a',
    { class: 'departure', href: scenePath(entry), style: `--row: ${index}` },
    h('span', { class: 'departure__platform', title: `Platform ${index + 1}` }, String(index + 1)),
    h(
      'span',
      { class: 'departure__main' },
      h('span', { class: 'departure__to', lang: 'en' }, entry.title),
      h('span', { class: 'departure__detail' }, entry.subtitle, online),
      h('span', { class: 'departure__blurb' }, entry.blurb),
      progress,
    ),
    h('span', { class: 'departure__go' }, 'Board', icon('arrow')),
  );
  return {
    key,
    element,
    showProgress(found, total, tasksDone, taskTotal) {
      progress.hidden = false;
      fill.style.width = `${total ? Math.round((found / total) * 100) : 0}%`;
      count.textContent = `Found ${found} / ${total} words` + (taskTotal ? ` · Tasks ${tasksDone} / ${taskTotal}` : '');
    },
  };
}
