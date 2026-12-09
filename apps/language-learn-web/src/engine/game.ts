// The page of one scene: wires the scene's 3D world (scenes/<id>/index.ts) to everything
// every scene shares — the learner's character, the follow camera, tapping things, word
// labels and cards, review, conversations, the start card, sign-in and sync.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Identity } from '../auth';
import { AVATARS, getAvatar, type AvatarId } from '../data/avatars';
import { getWord, registerWords, shortZh, type Word } from '../data/words';
import type { SceneEntry } from '../scenes/catalog';
import { GOOGLE_MARK, openSession, signIn, signOutNow } from '../session';
import { hasEnglishVoice, hasRecordings, loadVoices, setLearnerVoice, speak, speechSupported, unlockSpeech } from '../speech';
import { dueCards, markSeen, onStoreChange, saveAvatar, savedAvatar, savedName, seenAmong } from '../store';
import { DialoguePanel } from '../ui/dialoguePanel';
import { h, icon } from '../ui/dom';
import { LabelLayer } from '../ui/labels';
import { createNameField, type NameField } from '../ui/nameField';
import { ReviewModal } from '../ui/review';
import { WordSheet } from '../ui/wordSheet';
import { bounce, ease, onFrame, tick, tween } from '../world/anim';
import { Player } from '../world/player';
import { detectQuality, ToonRenderer } from '../world/renderer';
import { renderAvatarPortraits, type AvatarPortrait } from '../world/thumbs';
import { updateCutaways } from '../world/indoor';
import { Conversation } from './conversation';
import { addGlossary, addWordsToGlossary } from './glossary';
import { NavGrid } from './nav';
import { Room, type Look } from '../multiplayer/connection';
import { Crowd } from '../multiplayer/crowd';
import type { BuiltScene, Npc, Objective, SceneDefinition } from './scene';

interface Hit {
  object: THREE.Object3D;
  point: THREE.Vector3;
  wordId?: string;
  npc?: Npc;
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly toonRenderer: ToonRenderer;
  private readonly scene = new THREE.Scene();
  private readonly overlay = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1500);
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly labels: LabelLayer;
  private readonly propsByWord = new Map<string, THREE.Object3D[]>();
  private readonly labelAnchor = new THREE.Object3D();
  private readonly built: BuiltScene;
  private readonly npcs = new Map<string, Npc>();
  private readonly bubbles = new Map<string, HTMLElement>();
  /** This scene's words: the progress pill counts these. */
  private readonly sceneWordIds: string[];
  private readonly player: Player;
  private readonly marker: THREE.Mesh;
  private readonly sheet: WordSheet;
  private readonly panel: DialoguePanel;
  private readonly review: ReviewModal;
  private readonly conversation: Conversation;
  private readonly progressPill: HTMLElement;
  private readonly cardsBadge: HTMLElement;
  private readonly portraits: Map<AvatarId, AvatarPortrait>;
  private readonly avatarButton: HTMLButtonElement;
  private readonly avatarMenu: HTMLElement;
  private readonly accountLine: HTMLElement;
  /** The learner's name in the character menu, to change it mid-visit. */
  private readonly menuName: NameField;
  /** Rides on the player at the top of their head; the name tag is pinned to it. */
  private readonly nameAnchor = new THREE.Object3D();
  private readonly nameTag: HTMLElement;
  private learnerName: string | null = savedName();
  /** The signed-in learner; entering the scene waits for one. */
  private identity: Identity | null = null;
  /** Null until the learner picks a character (first visit). */
  private avatarId: AvatarId | null = getAvatar(savedAvatar())?.id ?? null;
  private readonly keys = new Set<string>();
  private removeWordLabel: (() => void) | null = null;
  private wordLabelTimer = 0;
  private toastTimer = 0;
  private toastElement: HTMLElement | null = null;
  private lastFrame = performance.now() / 1000;
  private lastHover = 0;
  private entered = false;
  /** The camera keeps the player centred; off while flying or during the conversation. */
  private following = false;
  /** On the way to someone: walking there, then turning to face them before talking. */
  private goingToTalk: { npc: Npc; phase: 'walking' | 'turning' } | null = null;
  /** Ways round walls and furniture, for scenes with rooms. */
  private readonly nav: NavGrid | null;
  private readonly objectiveElement: HTMLElement;
  private shownObjective = '';
  /** Bumped by each camera flight, so a newer one (or a snap) takes over. */
  private flight = 0;
  /** The other learners in this scene, and our place in its room (once in the scene). */
  private readonly crowd: Crowd;
  private room: Room | null = null;
  /** What was last told the room: our look (as JSON) and where we stood, and when. */
  private sentLook = '';
  private sentMove = { x: NaN, y: 0, z: 0, f: 0, time: 0 };

  constructor(
    private readonly root: HTMLElement,
    private readonly definition: SceneDefinition,
    private readonly entry: SceneEntry,
    notice?: string,
  ) {
    const { content } = definition;
    registerWords(content.words);
    // Scene words gloss themselves, over any hand-written entry.
    addGlossary(content.glossary);
    addWordsToGlossary(content.words);
    this.sceneWordIds = content.words.map((word) => word.id);

    const quality = detectQuality();
    this.canvas = h('canvas', { class: 'scene', 'aria-label': definition.canvasLabel });
    root.append(this.canvas);
    this.toonRenderer = new ToonRenderer(this.canvas, quality);

    // ── World ──
    // Before a first pick the fox stands in, unseen from the start camera's height.
    this.player = new Player(this.avatarId ?? 'fox');
    setLearnerVoice(this.learnerVoice(this.avatarId));
    // The scene's own panels (a shopping list) sit under the dialogue and review layers.
    const sceneUi = h('div', { class: 'scene-ui' });
    this.built = definition.build({
      quality,
      scene: this.scene,
      overlay: this.overlay,
      camera: this.camera,
      player: this.player,
      ui: sceneUi,
      isTalking: () => this.conversation?.isActive ?? false,
      snapCamera: () => this.snapCamera(),
    });
    const { built } = this;
    this.player.setWorld(built.ground, built.circles, built.boxes);
    this.nav = built.nav ? new NavGrid(built.nav, built.ground, built.circles, built.boxes) : null;
    this.player.place(built.spawn.x, built.spawn.z, built.spawn.facing);
    this.player.frozen = true;
    this.scene.add(this.player.group);
    this.scene.add(this.labelAnchor);
    for (const npc of built.npcs) {
      npc.rig.group.userData.npcId = npc.id;
      // Their role's label sits just above the head.
      npc.rig.headTop.userData.anchorY ??= 0.12;
      this.npcs.set(npc.id, npc);
    }

    // A soft ring on the ground where the player is walking to.
    this.marker = new THREE.Mesh(
      new THREE.RingGeometry(0.2, 0.28, 36),
      new THREE.MeshBasicMaterial({ color: '#fffbe8', transparent: true, opacity: 0.85, depthWrite: false }),
    );
    this.marker.rotation.x = -Math.PI / 2;
    this.marker.visible = false;
    this.overlay.add(this.marker);
    onFrame((time) => {
      if (!this.marker.visible) return;
      this.marker.scale.setScalar(1 + Math.sin(time * 6) * 0.08);
      if (!this.player.isMoving && !this.player.hasPath) this.marker.visible = false;
    });

    this.scene.traverse((object) => {
      const wordId = object.userData.wordId as string | undefined;
      if (!wordId) return;
      const list = this.propsByWord.get(wordId) ?? [];
      list.push(object);
      this.propsByWord.set(wordId, list);
    });

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.target.copy(this.followTarget());
    const { camera } = built;
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      enablePan: false,
      minDistance: camera.minDistance,
      maxDistance: camera.maxDistance,
      minPolarAngle: camera.minPolarAngle,
      maxPolarAngle: camera.maxPolarAngle,
      rotateSpeed: 0.6,
      zoomSpeed: 0.8,
    });

    // ── UI ──
    const labelRoot = h('div', { class: 'labels' });
    root.append(labelRoot);
    this.labels = new LabelLayer(labelRoot);

    this.progressPill = h('span', { class: 'pill', title: '在这个场景里发现的英文单词' });
    this.cardsBadge = h('span', { class: 'badge' });
    this.portraits = renderAvatarPortraits();
    this.avatarButton = h('button', { class: 'avatar-btn', 'aria-label': '换角色', 'aria-haspopup': 'true', onclick: () => this.toggleAvatarMenu() });
    this.avatarMenu = h(
      'div',
      { class: 'avatar-menu', role: 'menu', hidden: true },
      ...AVATARS.map((avatar) =>
        h(
          'button',
          { class: 'avatar-menu__item', role: 'menuitemradio', 'data-avatar': avatar.id, onclick: () => this.chooseFromMenu(avatar.id) },
          h('img', { src: this.portraits.get(avatar.id)?.face, alt: '' }),
          avatar.name,
        ),
      ),
    );
    this.menuName = createNameField('name-menu', '英文名');
    // Who is signed in, under the characters; filled in once known.
    this.accountLine = h('div', { class: 'avatar-menu__account', hidden: true });
    this.avatarMenu.append(h('div', { class: 'avatar-menu__name' }, this.menuName.element), this.accountLine);
    document.addEventListener('pointerdown', (event) => {
      if (this.avatarMenu.hidden) return;
      const target = event.target as HTMLElement;
      if (!target.closest('.avatar-menu, .avatar-btn')) this.avatarMenu.hidden = true;
    });
    this.refreshAvatarButton();
    root.append(
      h(
        'header',
        { class: 'topbar' },
        h(
          'div',
          { class: 'topbar__left' },
          // Back to the list of scenes.
          h('a', { class: 'logo', href: '/', title: '全部场景' }, icon('back'), h('span', { class: 'logo__text' }, entry.titleZh)),
          this.avatarButton,
          this.avatarMenu,
        ),
        h(
          'div',
          { class: 'topbar__right' },
          this.progressPill,
          h('button', { class: 'pill', onclick: () => this.openReview() }, icon('cards'), '词卡', this.cardsBadge),
        ),
      ),
    );

    this.sheet = new WordSheet((word) => this.toast(`「${word.en}」加入词卡了`));
    root.append(this.sheet.element);
    // What to do next (scenes with a story), under the top bar.
    this.objectiveElement = h('div', { class: 'objective', hidden: true, role: 'status' });
    root.append(this.objectiveElement);
    root.append(sceneUi);

    this.panel = new DialoguePanel({
      onReplay: () => this.conversation.replay('normal'),
      onSlow: () => this.conversation.replay('slow'),
      onLeave: () => this.conversation.stop(),
      // A word tapped in a line counts as found, like tapping the thing itself.
      onWord: (word) => {
        if (markSeen(word.id) && this.sceneWordIds.includes(word.id)) this.toast(`新发现第 ${seenAmong(this.sceneWordIds)} 个词：${word.en}`);
      },
    });
    root.append(this.panel.element);

    const voices = new Map(content.npcs.map((info) => [info.id, info]));
    this.conversation = new Conversation({
      panel: this.panel,
      player: this.player,
      scene: this.scene,
      speaker: (id) => {
        const npc = this.npcs.get(id);
        const info = voices.get(id);
        return npc && info ? { rig: npc.rig, name: info.name, voice: info.voice } : undefined;
      },
      findProp: (wordId) => this.propsByWord.get(wordId)?.[0],
      onEnd: () => {
        this.player.frozen = false;
        this.flyCamera(this.followCameraPosition(), this.followTarget(), () => (this.following = true));
      },
    });

    this.review = new ReviewModal(() => this.refreshHud());
    root.append(this.review.element);

    for (const npc of built.npcs) {
      const bubble = h(
        'div',
        { class: 'label label--talk', role: 'button', tabindex: '0', onclick: () => this.walkToTalk(npc) },
        h('div', { class: 'label__box' }, icon('chat'), npc.bubble),
      );
      bubble.hidden = true;
      this.labels.pin(bubble, npc.rig.headTop, 0.08);
      this.bubbles.set(npc.id, bubble);
    }

    // The learner's name over their own head (and, in a multiplayer mode, over others').
    this.player.group.add(this.nameAnchor);
    this.nameTag = h('div', { class: 'label label--name', 'aria-hidden': 'true' }, h('div', { class: 'label__box' }));
    this.nameTag.hidden = true;
    this.labels.pin(this.nameTag, this.nameAnchor, 0.06);
    this.refreshName();
    this.crowd = new Crowd({
      scene: this.scene,
      labels: this.labels,
      ground: built.ground,
      prop: (kind) => built.prop?.(kind) ?? null,
      maxShown: quality === 'low' ? 10 : 20,
    });

    onStoreChange(() => {
      this.refreshHud();
      this.refreshName();
    });
    setInterval(() => this.refreshHud(), 60_000);
    this.refreshHud();

    this.bindInput();
    this.showStart(notice);
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.loop();
    // Dev builds only: the running game on window, to inspect a scene from the console.
    if (import.meta.env.DEV) (window as unknown as { lingoGame?: unknown }).lingoGame = this;
  }

  // ── Camera placement ────────────────────────────────────────────────

  private followTarget(): THREE.Vector3 {
    return this.player.position.clone().add(new THREE.Vector3(0, this.player.chestHeight, 0));
  }

  /** Behind the player's back and a little to their right, looking past their shoulder. */
  private followCameraPosition(): THREE.Vector3 {
    const { back, side, up } = this.built.camera;
    const facing = this.player.facing;
    const behind = new THREE.Vector3(-Math.sin(facing), 0, -Math.cos(facing)).multiplyScalar(back);
    const right = new THREE.Vector3(-Math.cos(facing), 0, Math.sin(facing)).multiplyScalar(side);
    return this.followTarget().add(behind).add(right).add(new THREE.Vector3(0, up, 0));
  }

  private get isPortrait(): boolean {
    return this.root.clientWidth < this.root.clientHeight;
  }

  // ── Start screen ────────────────────────────────────────────────────

  private showStart(notice?: string): void {
    // Begin high above the scene; the camera flies down behind the player on entering.
    this.camera.position.copy(this.built.startCamera);
    this.controls.enabled = false;
    const { intro } = this.definition;
    const startName = createNameField('name-start', '英文名（可不填）');
    // A name that can't be used keeps the card up, with the hint showing.
    const enterButton = h('button', { class: 'btn btn--primary btn--block', onclick: () => startName.commit() && this.enter(start) });
    const signInButton = h('button', { class: 'btn btn--primary btn--block', onclick: () => void signIn() }, '用邮箱登录 / 注册');
    // Secondary: Google doesn't open in mainland China, so email stays the main way in.
    const googleButton = h(
      'button',
      { class: 'btn btn--secondary btn--block start__google', onclick: () => void signIn('google') },
      h('img', { src: GOOGLE_MARK, alt: '', width: '18', height: '18' }),
      '用 Google 登录',
    );
    const account = h('p', { class: 'start__account' });
    const items = AVATARS.map((avatar) =>
      h(
        'button',
        { class: 'picker__item', role: 'radio', 'data-avatar': avatar.id, onclick: () => pick(avatar.id) },
        h('img', { src: this.portraits.get(avatar.id)?.full, alt: '' }),
        h('span', {}, avatar.name),
      ),
    );
    // The first visit asks for a pick before entering; later visits keep the last one.
    let loading = true;
    const refresh = () => {
      for (const item of items) item.setAttribute('aria-checked', String(item.dataset.avatar === this.avatarId));
      enterButton.disabled = loading || this.avatarId === null;
      enterButton.textContent = loading ? '正在读取进度…' : this.avatarId === null ? '先选一个角色' : intro.enter;
    };
    const pick = (id: AvatarId) => {
      this.setAvatar(id);
      refresh();
    };
    refresh();
    const pickGroup = h(
      'div',
      {},
      h('p', { class: 'start__label' }, '你是谁？'),
      h('div', { class: 'picker', role: 'radiogroup', 'aria-label': '选一个角色' }, ...items),
      startName.element,
    );
    const note = h('p', { class: 'start__note' });
    const start = h(
      'div',
      { class: 'start' },
      h(
        'div',
        { class: 'start__card' },
        h('h1', { class: 'start__title' }, h('mark', {}, intro.title[0]), intro.title[1]),
        h('p', { class: 'start__sub' }, intro.sub),
        pickGroup,
        h('ol', { class: 'start__steps' }, ...intro.steps.map((step, index) => h('li', {}, h('span', { class: 'num' }, String(index + 1)), step))),
        signInButton,
        googleButton,
        enterButton,
        account,
        note,
        h('a', { class: 'start__back', href: '/' }, icon('back'), '看看别的场景'),
      ),
    );
    this.root.append(start);

    // Signed out: only the sign-in button. Signed in: the characters and the way in, once the
    // account's progress is here (it may bring a character).
    const showSignedIn = (signedIn: boolean) => {
      pickGroup.hidden = !signedIn;
      enterButton.hidden = !signedIn;
      account.hidden = !signedIn;
      signInButton.hidden = signedIn;
      googleButton.hidden = signedIn;
      note.textContent = signedIn ? '左上角能换角色。建议打开声音。' : '登录后，进度、词卡和角色都存在账号里，换设备也能接着玩。';
    };
    showSignedIn(false);
    signInButton.disabled = true;
    googleButton.disabled = true;
    signInButton.textContent = '正在确认登录…';
    if (notice) this.toast(notice, 4000);
    void (async () => {
      const session = await openSession({
        onIdentity: (identity) => {
          this.showIdentity(identity, account);
          showSignedIn(true);
          refresh();
        },
        // Mid-visit expiry: keep playing on this device; the next sign-in merges it in.
        onExpiredLater: () => this.toast('登录过期了，进度先存在这台设备上，重新登录后会合并进账号', 5000),
      });
      signInButton.disabled = false;
      googleButton.disabled = false;
      signInButton.textContent = '用邮箱登录 / 注册';
      if (session.state === 'signed-out') return;
      if (session.state === 'expired') {
        // Back to the sign-in buttons; what this browser holds merges in after signing in again.
        this.identity = null;
        this.accountLine.hidden = true;
        showSignedIn(false);
        note.textContent = '登录过期了，请重新登录。这台设备上的进度登录后会合并进账号。';
        return;
      }
      if (!session.synced) this.toast('没能读取账号里的进度，这次先存在这台设备上', 4000);
      this.useAvatar(getAvatar(savedAvatar())?.id ?? null);
      // The account may have brought a name.
      startName.reset();
      loading = false;
      refresh();
    })();
  }

  private showIdentity(identity: Identity, startLine: HTMLElement): void {
    this.identity = identity;
    const who = identity.email ?? '已登录';
    const signOutButton = () => h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void signOutNow() }, '退出');
    startLine.replaceChildren(h('span', {}, who), signOutButton());
    this.accountLine.replaceChildren(h('span', { class: 'avatar-menu__email' }, who), signOutButton());
    this.accountLine.hidden = false;
  }

  private enter(start: HTMLElement): void {
    if (this.avatarId === null || !this.identity) return;
    // Speech has to be unlocked inside this tap on iOS.
    unlockSpeech();
    start.hidden = true;
    void loadVoices().then(() => {
      // Recordings cover every line; the browser's own voices are only the fallback.
      if (!hasRecordings() && (!speechSupported() || !hasEnglishVoice())) this.toast('这个浏览器没有英文朗读声音，只能看文字', 4000);
    });
    // Into the scene's room as the camera flies down: others see this learner from now on.
    this.room ??= new Room(this.identity.id, `${this.entry.lang}/${this.entry.id}`, this.crowd);
    this.flyCamera(this.followCameraPosition(), this.followTarget(), () => {
      this.entered = true;
      this.following = true;
      this.player.frozen = false;
      this.refreshAvatarButton();
    }, 2.4);
  }

  // ── Character ───────────────────────────────────────────────────────

  /** A character the learner picked: shown and remembered (and so synced). */
  private setAvatar(id: AvatarId): void {
    saveAvatar(id);
    this.useAvatar(id);
  }

  /** Show a character without saving it again (e.g. the one their account came back with). */
  private useAvatar(id: AvatarId | null): void {
    this.avatarId = id;
    const shown = getAvatar(id ?? 'fox')!;
    this.player.setAvatar(shown.id);
    setLearnerVoice(this.learnerVoice(id));
    this.refreshAvatarButton();
  }

  /** The scene's own voice for the learner if it has one (the mother in the hospital). */
  private learnerVoice(id: AvatarId | null): string {
    return this.definition.content.learnerVoice ?? getAvatar(id ?? 'fox')!.voice;
  }

  private refreshAvatarButton(): void {
    const id = this.avatarId ?? 'fox';
    this.avatarButton.replaceChildren(h('img', { src: this.portraits.get(id)?.face, alt: '' }));
    this.avatarButton.hidden = !this.entered;
    this.avatarMenu.querySelectorAll<HTMLElement>('.avatar-menu__item').forEach((item) => {
      item.setAttribute('aria-checked', String(item.dataset.avatar === this.avatarId));
    });
  }

  private toggleAvatarMenu(): void {
    // Mid-conversation the character stays put (the camera is framed on them).
    if (this.conversation.isActive) {
      this.toast('说完话再换角色');
      return;
    }
    this.avatarMenu.hidden = !this.avatarMenu.hidden;
    if (!this.avatarMenu.hidden) this.menuName.reset();
  }

  /** The name tag follows the saved name (typed on the card or in the menu, or from the account). */
  private refreshName(): void {
    this.learnerName = savedName();
    this.nameTag.firstElementChild!.textContent = this.learnerName ?? '';
  }

  private chooseFromMenu(id: AvatarId): void {
    this.avatarMenu.hidden = true;
    if (id === this.avatarId) return;
    this.setAvatar(id);
    this.toast(`现在是${getAvatar(id)!.name}了`);
  }

  // ── Input ───────────────────────────────────────────────────────────

  private bindInput(): void {
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    this.canvas.addEventListener('pointerdown', (event) => {
      downX = event.clientX;
      downY = event.clientY;
      downTime = performance.now();
    });
    this.canvas.addEventListener('pointerup', (event) => {
      // A short press that barely moved is a tap; anything else was a camera drag.
      const moved = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (moved < 8 && performance.now() - downTime < 600 && this.controls.enabled) this.onTap(event);
    });
    this.canvas.addEventListener('pointermove', (event) => {
      if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
      const now = performance.now();
      if (now - this.lastHover < 70) return;
      this.lastHover = now;
      const hit = this.pick(event);
      this.canvas.classList.toggle('is-hover', !!hit && !!(hit.npc || (hit.wordId && !this.built.labelAtHit.has(hit.wordId))));
    });

    const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    window.addEventListener('keydown', (event) => {
      if (!movementKeys.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (!this.review.element.hidden) return;
      event.preventDefault();
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  /** Turn held keys into a world-space direction relative to where the camera looks. */
  private updateKeyboard(): void {
    const forwardAmount = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const rightAmount = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    if (!this.entered || this.conversation.isActive || (forwardAmount === 0 && rightAmount === 0)) {
      this.player.setInput(0, 0);
      return;
    }
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const move = new THREE.Vector3(forward.x * forwardAmount - forward.z * rightAmount, 0, forward.z * forwardAmount + forward.x * rightAmount);
    if (move.lengthSq() > 1) move.normalize();
    this.goingToTalk = null;
    this.marker.visible = false;
    this.player.setInput(move.x, move.z);
  }

  private pick(event: PointerEvent): Hit | null {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const { ground } = this.built;
    for (const intersection of this.raycaster.intersectObjects(this.scene.children, true)) {
      if (!isVisible(intersection.object)) continue;
      let object: THREE.Object3D | null = intersection.object;
      while (object) {
        if (object.userData.noPick) break;
        const npc = object.userData.npcId ? this.npcs.get(object.userData.npcId as string) : undefined;
        if (npc) return { object, point: intersection.point, npc };
        if (object.userData.terrain && ground.wordAt) return { object, point: intersection.point, wordId: ground.wordAt(intersection.point) };
        if (object.userData.wordId) return { object, point: intersection.point, wordId: object.userData.wordId };
        object = object.parent;
      }
    }
    return null;
  }

  private onTap(event: PointerEvent): void {
    const hit = this.pick(event);
    if (!hit) {
      this.sheet.hide();
      return;
    }
    if (hit.npc) {
      const { npc } = hit;
      if (this.conversation.isActive) {
        this.conversation.replay();
        return;
      }
      const role = npc.wordId ? getWord(npc.wordId) : null;
      const roleHit = role ? { object: npc.rig.headTop, point: hit.point, wordId: role.id } : null;
      if (npc.available?.() ?? true) {
        // Off to talk to them; their role ("nurse") shows over their head on the way.
        if (role && roleHit) this.showWordLabel(role, roleHit, markSeen(role.id));
        this.walkToTalk(npc);
      } else if (role && roleHit) {
        this.player.lookAt(npc.position.clone().setY(1.5));
        this.learn(role, roleHit);
      }
      return;
    }
    if (!hit.wordId) return;
    const word = getWord(hit.wordId);
    const isGround = this.built.groundWords.has(word.id) && this.built.ground.isWalkable(hit.point.x, hit.point.z);

    if (this.conversation.isActive) {
      if (isGround) return;
      // During the conversation a tap names the thing (or answers what was asked for).
      if (!this.built.noBounce.has(word.id)) bounce(hit.object);
      this.showWordLabel(word, hit, markSeen(word.id));
      if (this.conversation.isWaitingForPick) this.conversation.handlePick(word.id);
      else void speak(word.en);
      return;
    }
    if (isGround) {
      this.walkTo(hit.point, word);
      return;
    }
    if (!this.built.noBounce.has(word.id)) bounce(hit.object);
    this.player.lookAt(hit.point);
    this.learn(word, hit);
  }

  /** Say the word, open its card and count it as discovered. */
  private learn(word: Word, hit: Hit | null): void {
    const isNew = markSeen(word.id);
    if (hit) this.showWordLabel(word, hit, isNew);
    void speak(word.en);
    this.sheet.show(word);
    if (isNew) this.toast(`新发现第 ${seenAmong(this.sceneWordIds)} 个词：${word.en}`);
  }

  /** Waypoints to a point: round walls and furniture where the scene has rooms. */
  private route(to: THREE.Vector3): THREE.Vector3[] {
    const path = this.nav?.path(this.player.position, to);
    if (!path) return [to];
    // The grid stops at a cell centre near the goal; finish on the exact spot.
    const last = path[path.length - 1];
    if (!last || last.distanceTo(new THREE.Vector3(to.x, 0, to.z)) > 0.05) path.push(to.clone());
    return path;
  }

  private walkTo(point: THREE.Vector3, ground: Word): void {
    this.sheet.hide();
    this.goingToTalk = null;
    this.player.walkTo(this.route(point));
    this.marker.position.set(point.x, this.built.ground.heightAt(point.x, point.z) + 0.05, point.z);
    this.marker.visible = true;
    // The ground is a word too: a quiet label, which opens the card only if tapped.
    this.showWordLabel(ground, { object: this.labelAnchor, point, wordId: ground.id }, false, () => this.learn(ground, null));
  }

  private walkToTalk(npc: Npc): void {
    if (this.conversation.isActive || !this.entered || !(npc.available?.() ?? true)) return;
    this.sheet.hide();
    this.marker.visible = false;
    const goal = { npc, phase: 'walking' as 'walking' | 'turning' };
    this.goingToTalk = goal;
    const points = this.nav ? this.route(npc.talkSpot) : [...(npc.route?.(this.player.position) ?? []), npc.talkSpot.clone()];
    this.player.walkTo(points, () => {
      if (this.goingToTalk !== goal) return;
      goal.phase = 'turning';
      void this.player.turnTowards(npc.position).then(() => {
        if (this.goingToTalk !== goal) return;
        this.goingToTalk = null;
        this.startConversation(npc);
      });
    });
  }

  private showWordLabel(word: Word, hit: Hit, isNew: boolean, onClick?: () => void): void {
    this.removeWordLabel?.();
    window.clearTimeout(this.wordLabelTimer);
    const label = h(
      'div',
      { class: `label${isNew ? ' label--new' : ''}${onClick ? ' label--ground' : ''}` },
      h('div', { class: 'label__box' }, h('span', { class: 'label__word', lang: 'en' }, word.en), h('span', { class: 'label__zh' }, shortZh(word))),
    );
    if (onClick) {
      label.setAttribute('role', 'button');
      label.addEventListener('click', onClick);
    }
    let target: THREE.Object3D = hit.object;
    let offset = (hit.object.userData.anchorY as number | undefined) ?? 0.4;
    const atHit = this.built.labelAtHit.get(word.id);
    if (atHit !== undefined || onClick) {
      this.labelAnchor.position.copy(hit.point);
      target = this.labelAnchor;
      offset = atHit ?? 0.35;
    } else {
      // The tag's anchor height is in the object's local units; account for its scale.
      offset *= hit.object.getWorldScale(new THREE.Vector3()).y;
    }
    const remove = this.labels.pin(label, target, offset);
    this.removeWordLabel = remove;
    this.wordLabelTimer = window.setTimeout(() => {
      label.classList.add('label--fade');
      window.setTimeout(() => {
        remove();
        if (this.removeWordLabel === remove) this.removeWordLabel = null;
      }, 400);
    }, onClick ? 3200 : 2600);
  }

  // ── Conversation / review ───────────────────────────────────────────

  private startConversation(npc: Npc): void {
    this.sheet.hide();
    this.player.frozen = true;
    this.following = false;
    const { position, target } = npc.talkCamera(this.isPortrait);
    this.flyCamera(position, target);
    this.conversation.start(npc.id, () => npc.conversation());
  }

  private flyCamera(position: THREE.Vector3, target: THREE.Vector3, then?: () => void, duration = 1.0): void {
    const fromPosition = this.camera.position.clone();
    const fromTarget = this.controls.target.clone();
    const flight = ++this.flight;
    this.controls.enabled = false;
    this.following = false;
    void tween(duration, (t) => {
      if (flight !== this.flight) return;
      const eased = ease.inOutCubic(t);
      this.camera.position.lerpVectors(fromPosition, position, eased);
      this.controls.target.lerpVectors(fromTarget, target, eased);
    }).then(() => {
      if (flight !== this.flight) return;
      this.controls.enabled = true;
      then?.();
    });
  }

  /** Straight behind the learner, following, with no flight (the scene moved them). */
  private snapCamera(): void {
    this.flight++;
    this.controls.target.copy(this.followTarget());
    this.camera.position.copy(this.followCameraPosition());
    this.controls.enabled = true;
    this.following = this.entered && !this.conversation.isActive;
  }

  private refreshObjective(): void {
    const objective: Objective | null = this.entered ? (this.built.objective?.() ?? null) : null;
    const key = objective ? `${objective.text}|${objective.action?.label ?? ''}` : '';
    if (key === this.shownObjective) return;
    this.shownObjective = key;
    this.objectiveElement.hidden = !objective;
    if (!objective) return;
    this.objectiveElement.replaceChildren(
      h('span', { class: 'objective__dot' }),
      h('span', { class: 'objective__text' }, objective.text),
      ...(objective.action ? [h('button', { class: 'objective__action', onclick: () => objective.action!.onClick() }, objective.action.label)] : []),
    );
  }

  private openReview(): void {
    this.sheet.hide();
    this.review.open();
  }

  private refreshHud(): void {
    this.progressPill.replaceChildren('已发现 ', h('b', {}, String(seenAmong(this.sceneWordIds))), ` / ${this.sceneWordIds.length}`);
    const due = dueCards().length;
    this.cardsBadge.textContent = String(due);
    this.cardsBadge.classList.toggle('badge--zero', due === 0);
  }

  private toast(message: string, duration = 2200): void {
    this.toastElement?.remove();
    window.clearTimeout(this.toastTimer);
    this.toastElement = h('div', { class: 'toast', role: 'status' }, icon('sparkle'), message);
    this.root.append(this.toastElement);
    this.toastTimer = window.setTimeout(() => {
      this.toastElement?.remove();
      this.toastElement = null;
    }, duration);
  }

  // ── Frame loop ──────────────────────────────────────────────────────

  private resize(): void {
    const width = this.root.clientWidth;
    const height = this.root.clientHeight;
    this.camera.aspect = width / height;
    const { fov } = this.built.camera;
    this.camera.fov = width < height ? fov.portrait : fov.landscape;
    this.camera.updateProjectionMatrix();
    this.toonRenderer.setSize(width, height);
  }

  /** Tell the room how this learner looks (when it changes) and where they are (as they move). */
  private shareSelf(now: number): void {
    const { room, player } = this;
    if (!room) return;
    const look: Look = {
      ...(this.learnerName ? { name: this.learnerName } : {}),
      avatar: this.avatarId ?? 'fox',
      outfit: player.wearing,
      ...this.built.carrying?.(),
      perched: player.isPerched,
      curled: player.isCurled,
      talking: this.conversation.isActive,
    };
    const lookJson = JSON.stringify(look);
    if (lookJson !== this.sentLook) {
      this.sentLook = lookJson;
      room.sendLook(look);
    }
    // Ten times a second while moving or turning; nothing while standing still.
    const sent = this.sentMove;
    if (now - sent.time < 0.1) return;
    const { x, y, z } = player.position;
    const turned = Math.abs(Math.atan2(Math.sin(player.facing - sent.f), Math.cos(player.facing - sent.f)));
    if (Math.hypot(x - sent.x, z - sent.z) < 0.01 && Math.abs(y - sent.y) < 0.01 && turned < 0.02) return;
    this.sentMove = { x, y, z, f: player.facing, time: now };
    const round = (value: number) => Math.round(value * 1000) / 1000;
    room.sendMove({ x: round(x), y: round(y), z: round(z), f: round(player.facing), m: player.isMoving ? 1 : 0 });
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    const now = performance.now() / 1000;
    const delta = Math.min(0.05, now - this.lastFrame);
    this.lastFrame = now;
    this.updateKeyboard();
    tick(now, delta);

    // A walk to someone that was interrupted (keys, or blocked) no longer counts.
    if (this.goingToTalk?.phase === 'walking' && !this.player.hasPath && !this.player.isMoving) this.goingToTalk = null;
    for (const [id, bubble] of this.bubbles) {
      const npc = this.npcs.get(id)!;
      bubble.hidden = !this.entered || this.conversation.isActive || this.goingToTalk !== null || !(npc.available?.() ?? true);
    }
    // Hidden in conversations: the camera is close in on the two faces then.
    this.nameTag.hidden = !this.entered || this.conversation.isActive || !this.learnerName;
    this.nameAnchor.position.y = this.player.headTop;
    this.shareSelf(now);
    this.crowd.update(this.player.position, !this.entered || this.conversation.isActive);

    if (this.following) {
      // Move the orbit centre (and the camera with it) toward the player, smoothly.
      const step = this.followTarget().sub(this.controls.target).multiplyScalar(1 - Math.exp(-7 * delta));
      this.controls.target.add(step);
      this.camera.position.add(step);
    }
    if (this.controls.enabled) this.controls.update();
    else this.camera.lookAt(this.controls.target);
    // Never let the camera dip into the ground.
    const floor = this.built.ground.heightAt(this.camera.position.x, this.camera.position.z) + 0.5;
    if (this.camera.position.y < floor) this.camera.position.y = floor;
    if (this.built.cutaways) updateCutaways(this.built.cutaways, this.camera.position, this.controls.target, delta);

    this.built.update?.(delta);
    this.refreshObjective();
    this.toonRenderer.render(this.scene, this.overlay, this.camera);
    this.labels.update(this.camera, this.root.clientWidth, this.root.clientHeight);
  };
}

function isVisible(object: THREE.Object3D): boolean {
  for (let current: THREE.Object3D | null = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}
