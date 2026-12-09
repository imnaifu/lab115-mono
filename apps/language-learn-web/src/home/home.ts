// The front page: every scene as a card, plus sign-in. Plain DOM and no three.js, so it opens
// fast; a scene's 3D code is fetched only once one is opened.

import type { Identity } from '../auth';
import { SCENES, scenePath, type SceneEntry } from '../scenes/catalog';
import { GOOGLE_MARK, openSession, signIn, signOutNow } from '../session';
import { dueCards } from '../store';
import { h, icon } from '../ui/dom';

export function showHome(root: HTMLElement, notice?: string): void {
  document.title = 'lingo · 在 3D 场景里学英语';
  // The list scrolls; scene pages keep the page fixed under the canvas.
  document.documentElement.classList.add('is-page');

  const account = h('div', { class: 'home__account' });
  const signInBox = h(
    'div',
    { class: 'home__signin', hidden: true },
    h('p', { class: 'home__signin-text' }, '先登录：进度、词卡和角色都存在账号里，换设备也能接着玩。'),
    h('div', { class: 'home__signin-buttons' },
      h('button', { class: 'btn btn--primary', onclick: () => void signIn() }, '用邮箱登录 / 注册'),
      h(
        'button',
        { class: 'btn btn--secondary start__google', onclick: () => void signIn('google') },
        h('img', { src: GOOGLE_MARK, alt: '', width: '18', height: '18' }),
        '用 Google 登录',
      ),
    ),
  );
  const status = h('p', { class: 'home__status', role: 'status' });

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
          h('h1', { class: 'home__title' }, '在 3D 场景里', h('mark', {}, '学英语')),
          h('p', { class: 'home__sub' }, '走进一个个小场景：点任何东西听它的英文，跟场景里的人用英语办事，喜欢的词存成词卡。'),
          signInBox,
          status,
        ),
        h(
          'section',
          { class: 'home__scenes', 'aria-label': '场景' },
          h('h2', { class: 'home__heading' }, '场景', h('span', { class: 'home__count' }, `${SCENES.length} 个`)),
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
      void showOnline(session.identity);
      const due = dueCards().length;
      if (!notice && due > 0) status.textContent = `有 ${due} 张词卡该复习了，进任何一个场景点右上角「词卡」。`;
      return;
    }
    signInBox.hidden = false;
    if (session.state === 'expired') status.textContent = '登录过期了，请重新登录。这台设备上的进度登录后会合并进账号。';
  })();
}

function showAccount(account: HTMLElement, identity: Identity): void {
  account.replaceChildren(
    h('span', { class: 'home__email' }, identity.email ?? '已登录'),
    h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void signOutNow() }, '退出'),
  );
}

/** Each card's "N 人在线", filled in once signed in (the game server only answers learners). */
const onlineBadges = new Map<string, HTMLElement>();

async function showOnline(identity: Identity): Promise<void> {
  try {
    // Fetched only now: the list itself stays light.
    const { onlineCounts } = await import('../multiplayer/connection');
    const counts = await onlineCounts(identity.id);
    for (const [scene, badge] of onlineBadges) {
      const count = counts[scene] ?? 0;
      badge.textContent = `${count} 人在线`;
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
      h('h3', { class: 'scene-card__title' }, entry.titleZh, online),
      h('p', { class: 'scene-card__blurb' }, entry.blurb),
      h('span', { class: 'scene-card__go' }, '进去看看', icon('arrow')),
    ),
  );
}
