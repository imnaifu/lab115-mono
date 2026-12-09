// Wires the 3D village, the player, the overlay UI and the learning logic together.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { completeSignIn, currentIdentity, SessionExpiredError, signIn, signOut, type Identity } from './auth';
import { Conversation } from './conversation';
import { AVATARS, getAvatar, type AvatarId } from './data/avatars';
import { VENDOR_NAME } from './data/dialogue';
import { getWord, WORDS, type Word } from './data/words';
import { hasEnglishVoice, hasRecordings, loadVoices, setLearnerVoice, speak, speechSupported, unlockSpeech } from './speech';
import { dueCards, markSeen, onStoreChange, saveAvatar, savedAvatar, seenCount } from './store';
import { endSync, startSync } from './sync';
import { DialoguePanel } from './ui/dialoguePanel';
import { h, icon } from './ui/dom';
import { LabelLayer } from './ui/labels';
import { ReviewModal } from './ui/review';
import { WordSheet } from './ui/wordSheet';
import { bounce, ease, onFrame, tick, tween } from './world/anim';
import { buildEnvironment, PATH_HALF_WIDTH, pathZ, type Environment } from './world/environment';
import { buildGrass, type Grass } from './world/grass';
import { Player, type BoxCollider, type CircleCollider } from './world/player';
import { detectQuality, ToonRenderer } from './world/renderer';
import { buildStall } from './world/stall';
import { isWalkable, terrainHeight, terrainWordAt } from './world/terrain';
import { renderAvatarPortraits, renderFruitIcons, type AvatarPortrait } from './world/thumbs';
import { buildForest } from './world/trees';
import { buildVendor } from './world/vendor';
import { buildVillage } from './world/village';

// Big things: label the spot that was tapped rather than the object's origin.
const LABEL_AT_HIT = new Set(['grass', 'path', 'mountain', 'cloud', 'hill', 'cliff', 'stall', 'house', 'roof', 'fence', 'tree']);
// Too big (or silly) to hop when tapped.
const NO_BOUNCE = new Set(['grass', 'path', 'mountain', 'cloud', 'hill', 'cliff', 'stall', 'house', 'roof', 'well', 'fence', 'tree']);
// Tapping these inside the walkable area means "walk there".
const GROUND_WORDS = new Set(['grass', 'path']);

const ROSIE_POSITION = new THREE.Vector3(0, 0, -0.95);
// Where the player stands to talk: in front of the counter, a little to the left, so the
// camera can look over their shoulder at Rosie and still see the whole counter.
const TALK_SPOT = new THREE.Vector3(-0.95, 0, 1.4);
const PLAYER_START = { x: 1.6, z: 7.4, facing: Math.PI + 0.2 };
// Camera relative to the point it orbits (the player's chest), behind and a bit above.
const FOLLOW_BACK = 5.2;
const FOLLOW_UP = 1.6;
const FOLLOW_SIDE = 1.0;
// Google's four-colour "G", which its sign-in branding rules ask for on a Google button.
const GOOGLE_MARK =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>' +
      '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>' +
      '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>' +
      '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>' +
      '</svg>',
  );

interface Hit {
  object: THREE.Object3D;
  point: THREE.Vector3;
  wordId?: string;
  vendor?: boolean;
}

export class App {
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
  private readonly environment: Environment;
  private readonly grass: Grass;
  private readonly player: Player;
  private readonly marker: THREE.Mesh;
  private readonly sheet: WordSheet;
  private readonly panel: DialoguePanel;
  private readonly review: ReviewModal;
  private readonly conversation: Conversation;
  private readonly progressPill: HTMLElement;
  private readonly cardsBadge: HTMLElement;
  private readonly talkBubble: HTMLElement;
  private readonly portraits: Map<AvatarId, AvatarPortrait>;
  private readonly avatarButton: HTMLButtonElement;
  private readonly avatarMenu: HTMLElement;
  private readonly accountLine: HTMLElement;
  /** The signed-in learner; entering the village waits for one. */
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
  /** On the way to Rosie: walking there, then turning to face her before talking. */
  private goingToTalk: 'walking' | 'turning' | null = null;

  constructor(private readonly root: HTMLElement) {
    const quality = detectQuality();
    this.canvas = h('canvas', { class: 'scene', 'aria-label': '3D 村子：点地面走过去，点任何东西听它的英文' });
    root.append(this.canvas);
    this.toonRenderer = new ToonRenderer(this.canvas, quality);

    // ── World ──
    const grassRadius = quality === 'high' ? 30 : 24;
    this.environment = buildEnvironment(this.scene, quality, grassRadius);
    this.scene.add(buildForest(quality));
    const stall = buildStall();
    this.scene.add(stall.group);
    const village = buildVillage();
    this.scene.add(village.group);
    this.scene.add(this.labelAnchor);

    const circles: CircleCollider[] = [...village.colliders, { x: -2.25, z: 0.65, radius: 0.6 }];
    // The counter, with Rosie's space behind it.
    const boxes: BoxCollider[] = [{ minX: -1.78, maxX: 1.78, minZ: -1.35, maxZ: 0.6 }];
    // Before a first pick the fox stands in, unseen from the start camera's height.
    this.player = new Player(circles, boxes, this.avatarId ?? 'fox');
    setLearnerVoice(getAvatar(this.avatarId ?? 'fox')!.voice);
    this.player.place(PLAYER_START.x, PLAYER_START.z, PLAYER_START.facing);
    this.player.frozen = true;
    this.scene.add(this.player.group);

    const playerHead = new THREE.Vector3();
    const vendor = buildVendor(() => {
      // Rosie looks at the player when they are close or talking to her, else at the camera.
      playerHead.copy(this.player.position).setY(this.player.position.y + this.player.eyeHeight);
      return this.conversation?.isActive || playerHead.distanceTo(ROSIE_POSITION) < 6 ? playerHead : this.camera.position;
    });
    vendor.group.position.copy(ROSIE_POSITION);
    this.scene.add(vendor.group);

    this.overlay.fog = this.scene.fog;
    this.grass = buildGrass(quality, {
      radius: grassRadius,
      isBlocked: (x, z) =>
        Math.abs(z - pathZ(x)) < PATH_HALF_WIDTH * 1.15 ||
        village.obstacles.some((obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius),
    });
    this.overlay.add(this.grass.mesh);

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
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.08,
      enablePan: false,
      minDistance: 2.5,
      maxDistance: 14,
      minPolarAngle: 0.25,
      maxPolarAngle: 1.5,
      rotateSpeed: 0.6,
      zoomSpeed: 0.8,
    });

    // ── UI ──
    const labelRoot = h('div', { class: 'labels' });
    root.append(labelRoot);
    this.labels = new LabelLayer(labelRoot);

    this.progressPill = h('span', { class: 'pill', title: '在村子里发现的英文单词' });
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
    // Who is signed in, under the characters; filled in once known.
    this.accountLine = h('div', { class: 'avatar-menu__account', hidden: true });
    this.avatarMenu.append(this.accountLine);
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
          h('div', { class: 'logo' }, h('span', { class: 'logo__mark', 'aria-hidden': 'true' }, 'E'), h('span', { class: 'logo__text' }, 'English Village')),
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

    const shoppingList = h(
      'aside',
      { class: 'shopping', hidden: true, 'aria-label': '购物清单' },
      h('p', { class: 'shopping__title' }, '购物清单'),
      h('div', { class: 'shopping__items' }),
      h('div', { class: 'shopping__check' }, '✓ 买齐了'),
    );
    root.append(shoppingList);

    this.panel = new DialoguePanel({
      onReplay: () => this.conversation.replay('normal'),
      onSlow: () => this.conversation.replay('slow'),
      onLeave: () => this.conversation.stop(),
    });
    root.append(this.panel.element);

    this.conversation = new Conversation({
      panel: this.panel,
      stall,
      vendor,
      player: this.player,
      scene: this.scene,
      fruitIcons: renderFruitIcons(['apple', 'banana', 'orange', 'lemon', 'pear']),
      shoppingList,
      findProp: (wordId) => this.propsByWord.get(wordId)?.[0],
      onEnd: () => {
        this.player.frozen = false;
        this.flyCamera(this.followCameraPosition(), this.followTarget(), () => (this.following = true));
      },
    });

    this.review = new ReviewModal(() => this.refreshHud());
    root.append(this.review.element);

    this.talkBubble = h(
      'div',
      { class: 'label label--talk', role: 'button', tabindex: '0', onclick: () => this.walkToTalk() },
      h('div', { class: 'label__box' }, icon('chat'), `和 ${VENDOR_NAME} 说话`),
    );
    this.talkBubble.hidden = true;
    this.labels.pin(this.talkBubble, vendor.headTop, 0.08);

    onStoreChange(() => this.refreshHud());
    setInterval(() => this.refreshHud(), 60_000);
    this.refreshHud();

    this.bindInput();
    this.showStart();
    window.addEventListener('resize', () => this.resize());
    this.resize();
    this.loop();
  }

  // ── Camera placement ────────────────────────────────────────────────

  private followTarget(): THREE.Vector3 {
    return this.player.position.clone().add(new THREE.Vector3(0, this.player.chestHeight, 0));
  }

  /** Behind the player's back and a little to their right, looking past their shoulder. */
  private followCameraPosition(): THREE.Vector3 {
    const facing = this.player.facing;
    const back = new THREE.Vector3(-Math.sin(facing), 0, -Math.cos(facing)).multiplyScalar(FOLLOW_BACK);
    const right = new THREE.Vector3(-Math.cos(facing), 0, Math.sin(facing)).multiplyScalar(FOLLOW_SIDE);
    return this.followTarget().add(back).add(right).add(new THREE.Vector3(0, FOLLOW_UP, 0));
  }

  private talkCamera(): { position: THREE.Vector3; target: THREE.Vector3 } {
    // Portrait screens are narrow: come round further behind the player so both fit. Kept
    // low: the player is a small animal, and the dialogue panel covers the bottom of the view.
    const portrait = this.root.clientWidth < this.root.clientHeight;
    return portrait
      ? { position: new THREE.Vector3(0.1, 2.6, 6.4), target: new THREE.Vector3(-0.15, 0.3, -0.2) }
      : { position: new THREE.Vector3(1.45, 1.95, 4.9), target: new THREE.Vector3(-0.3, 0.85, -0.35) };
  }

  // ── Start screen ────────────────────────────────────────────────────

  private showStart(): void {
    // Begin high above the village; the camera flies down behind the player on entering.
    this.camera.position.set(16, 13, 26);
    this.controls.enabled = false;
    const enterButton = h('button', { class: 'btn btn--primary btn--block', onclick: () => this.enter(start) });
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
      enterButton.textContent = loading ? '正在读取进度…' : this.avatarId === null ? '先选一个角色' : '进入村子';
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
    );
    const note = h('p', { class: 'start__note' });
    const start = h(
      'div',
      { class: 'start' },
      h(
        'div',
        { class: 'start__card' },
        h('h1', { class: 'start__title' }, h('mark', {}, 'English'), ' Village'),
        h('p', { class: 'start__sub' }, '在一个小村子里学英语。没有课，看到什么就点什么。'),
        pickGroup,
        h(
          'ol',
          { class: 'start__steps' },
          h('li', {}, h('span', { class: 'num' }, '1'), '点地面走过去（电脑也能用 WASD），拖动转视角'),
          h('li', {}, h('span', { class: 'num' }, '2'), '点任何东西：听它的英文，看中文意思，存成词卡'),
          h('li', {}, h('span', { class: 'num' }, '3'), `点摊主 ${VENDOR_NAME}，用英语买一次水果`),
        ),
        signInButton,
        googleButton,
        enterButton,
        account,
        note,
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
    void (async () => {
      try {
        await completeSignIn();
      } catch {
        this.toast('登录没有完成，请再试一次', 4000);
      }
      const identity = await currentIdentity().catch(() => null);
      signInButton.disabled = false;
      googleButton.disabled = false;
      signInButton.textContent = '用邮箱登录 / 注册';
      if (!identity) return;
      this.showIdentity(identity, account);
      showSignedIn(true);
      refresh();
      try {
        // Mid-visit expiry: keep playing on this device; the next sign-in merges it in.
        await startSync(identity, () => this.toast('登录过期了，进度先存在这台设备上，重新登录后会合并进账号', 5000));
      } catch (error) {
        if (error instanceof SessionExpiredError) {
          // Back to the sign-in buttons; what this browser holds merges in after signing in again.
          this.identity = null;
          this.accountLine.hidden = true;
          showSignedIn(false);
          note.textContent = '登录过期了，请重新登录。这台设备上的进度登录后会合并进账号。';
          return;
        }
        this.toast('没能读取账号里的进度，这次先存在这台设备上', 4000);
      }
      this.useAvatar(getAvatar(savedAvatar())?.id ?? null);
      loading = false;
      refresh();
    })();
  }

  private showIdentity(identity: Identity, startLine: HTMLElement): void {
    this.identity = identity;
    const who = identity.email ?? '已登录';
    const signOutButton = () => h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void this.signOutNow() }, '退出');
    startLine.replaceChildren(h('span', {}, who), signOutButton());
    this.accountLine.replaceChildren(h('span', { class: 'avatar-menu__email' }, who), signOutButton());
    this.accountLine.hidden = false;
  }

  private async signOutNow(): Promise<void> {
    // Pending changes go up first, then this browser forgets the learner and Logto signs out.
    await endSync();
    await signOut();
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
    setLearnerVoice(shown.voice);
    this.refreshAvatarButton();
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
      this.toast('买完东西再换角色');
      return;
    }
    this.avatarMenu.hidden = !this.avatarMenu.hidden;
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
      this.canvas.classList.toggle('is-hover', !!hit && !!(hit.vendor || (hit.wordId && !LABEL_AT_HIT.has(hit.wordId))));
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
    for (const intersection of this.raycaster.intersectObjects(this.scene.children, true)) {
      if (!isVisible(intersection.object)) continue;
      let object: THREE.Object3D | null = intersection.object;
      while (object) {
        if (object.userData.noPick) break;
        if (object.userData.vendor) return { object, point: intersection.point, vendor: true };
        if (object.userData.terrain) return { object, point: intersection.point, wordId: terrainWordAt(intersection.point) };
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
    if (hit.vendor) {
      if (this.conversation.isActive) this.conversation.replay();
      else this.walkToTalk();
      return;
    }
    if (!hit.wordId) return;
    const word = getWord(hit.wordId);
    const isGround = GROUND_WORDS.has(word.id) && isWalkable(hit.point.x, hit.point.z);

    if (this.conversation.isActive) {
      if (isGround) return;
      // During the conversation a tap names the thing (or answers Rosie's request).
      if (!NO_BOUNCE.has(word.id)) bounce(hit.object);
      this.showWordLabel(word, hit, markSeen(word.id));
      if (this.conversation.isWaitingForPick) this.conversation.handlePick(word.id);
      else void speak(word.en);
      return;
    }
    if (isGround) {
      this.walkTo(hit.point, word);
      return;
    }
    if (!NO_BOUNCE.has(word.id)) bounce(hit.object);
    this.player.lookAt(hit.point);
    this.learn(word, hit);
  }

  /** Say the word, open its card and count it as discovered. */
  private learn(word: Word, hit: Hit | null): void {
    const isNew = markSeen(word.id);
    if (hit) this.showWordLabel(word, hit, isNew);
    void speak(word.en);
    this.sheet.show(word);
    if (isNew) this.toast(`新发现第 ${seenCount()} 个词：${word.en}`);
  }

  private walkTo(point: THREE.Vector3, ground: Word): void {
    this.sheet.hide();
    this.goingToTalk = null;
    this.player.walkTo([point]);
    this.marker.position.set(point.x, terrainHeight(point.x, point.z) + 0.05, point.z);
    this.marker.visible = true;
    // The ground is a word too: a quiet label, which opens the card only if tapped.
    this.showWordLabel(ground, { object: this.labelAnchor, point, wordId: ground.id }, false, () => this.learn(ground, null));
  }

  private walkToTalk(): void {
    if (this.conversation.isActive || !this.entered) return;
    this.sheet.hide();
    this.marker.visible = false;
    this.goingToTalk = 'walking';
    const spot = new THREE.Vector3(TALK_SPOT.x, 0, TALK_SPOT.z);
    const points: THREE.Vector3[] = [];
    const { x, z } = this.player.position;
    // From behind or beside the stall, go round its corner first instead of into it.
    if (z < 0.95 && Math.abs(x) < 2.8) points.push(new THREE.Vector3(x >= 0 ? 2.5 : -2.5, 0, 1.5));
    points.push(spot);
    this.player.walkTo(points, () => {
      if (this.goingToTalk !== 'walking') return;
      this.goingToTalk = 'turning';
      void this.player.turnTowards(ROSIE_POSITION).then(() => {
        if (this.goingToTalk !== 'turning') return;
        this.goingToTalk = null;
        this.startConversation();
      });
    });
  }

  private showWordLabel(word: Word, hit: Hit, isNew: boolean, onClick?: () => void): void {
    this.removeWordLabel?.();
    window.clearTimeout(this.wordLabelTimer);
    const label = h(
      'div',
      { class: `label${isNew ? ' label--new' : ''}${onClick ? ' label--ground' : ''}` },
      h('div', { class: 'label__box' }, h('span', { class: 'label__word', lang: 'en' }, word.en), h('span', { class: 'label__zh' }, word.zh.split('；')[0])),
    );
    if (onClick) {
      label.setAttribute('role', 'button');
      label.addEventListener('click', onClick);
    }
    let target: THREE.Object3D = hit.object;
    let offset = (hit.object.userData.anchorY as number | undefined) ?? 0.4;
    if (LABEL_AT_HIT.has(word.id) || onClick) {
      this.labelAnchor.position.copy(hit.point);
      target = this.labelAnchor;
      offset = word.id === 'mountain' || word.id === 'cloud' ? 2 : word.id === 'hill' || word.id === 'cliff' ? 1.5 : 0.35;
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

  private startConversation(): void {
    this.sheet.hide();
    this.player.frozen = true;
    this.following = false;
    const { position, target } = this.talkCamera();
    this.flyCamera(position, target);
    this.conversation.start();
  }

  private flyCamera(position: THREE.Vector3, target: THREE.Vector3, then?: () => void, duration = 1.0): void {
    const fromPosition = this.camera.position.clone();
    const fromTarget = this.controls.target.clone();
    this.controls.enabled = false;
    this.following = false;
    void tween(duration, (t) => {
      const eased = ease.inOutCubic(t);
      this.camera.position.lerpVectors(fromPosition, position, eased);
      this.controls.target.lerpVectors(fromTarget, target, eased);
    }).then(() => {
      this.controls.enabled = true;
      then?.();
    });
  }

  private openReview(): void {
    this.sheet.hide();
    this.review.open();
  }

  private refreshHud(): void {
    this.progressPill.replaceChildren('已发现 ', h('b', {}, String(seenCount())), ` / ${WORDS.length}`);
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
    // Narrow (portrait) screens get a wider view so the stall still fits.
    this.camera.fov = width < height ? 58 : 42;
    this.camera.updateProjectionMatrix();
    this.toonRenderer.setSize(width, height);
  }

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    const now = performance.now() / 1000;
    const delta = Math.min(0.05, now - this.lastFrame);
    this.lastFrame = now;
    this.updateKeyboard();
    tick(now, delta);

    // A walk to Rosie that was interrupted (keys, or blocked) no longer counts.
    if (this.goingToTalk === 'walking' && !this.player.hasPath && !this.player.isMoving) this.goingToTalk = null;
    this.talkBubble.hidden = !this.entered || this.conversation.isActive || this.goingToTalk !== null;

    if (this.following) {
      // Move the orbit centre (and the camera with it) toward the player, smoothly.
      const step = this.followTarget().sub(this.controls.target).multiplyScalar(1 - Math.exp(-7 * delta));
      this.controls.target.add(step);
      this.camera.position.add(step);
    }
    if (this.controls.enabled) this.controls.update();
    else this.camera.lookAt(this.controls.target);
    // Never let the camera dip into a hillside.
    const ground = terrainHeight(this.camera.position.x, this.camera.position.z) + 0.5;
    if (this.camera.position.y < ground) this.camera.position.y = ground;

    this.environment.followShadow(this.player.position);
    this.grass.setPusher(this.player.position);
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
