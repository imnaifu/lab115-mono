// The page of one scene: wires the scene's 3D world (scenes/<id>/index.ts) to everything
// every scene shares — the learner's character, the follow camera, tapping things, word
// labels and cards, the word book, conversations, the start card, sign-in and sync.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Identity } from '../auth';
import { AVATARS, DEFAULT_AVATAR, getAvatar, type AvatarId } from '../data/avatars';
import { setTranslations, type NativeLang } from '../data/native';
import { getWord, registerWords, type Word } from '../data/words';
import { startMusic } from '../music';
import type { SceneEntry } from '../scenes/catalog';
import { GOOGLE_MARK, openSession, signIn, signOutNow } from '../session';
import { hasEnglishVoice, hasRecordings, loadVoices, setLearnerVoice, speak, speechSupported, unlockSpeech } from '../speech';
import { allCards, completeTask, hasSetUp, markSeen, onStoreChange, saveAvatar, savedAvatar, savedName, savedNative, saveNative, seenAmong, taskCount } from '../store';
import { DialoguePanel } from '../ui/dialoguePanel';
import { h, icon } from '../ui/dom';
import { LabelLayer } from '../ui/labels';
import { createMusicChoices } from '../ui/musicChoices';
import { TaskPanel } from '../ui/taskPanel';
import { createNameField, type NameField } from '../ui/nameField';
import { createNativePicker, type NativePicker } from '../ui/nativePicker';
import { WordBook } from '../ui/wordBook';
import { WordSheet } from '../ui/wordSheet';
import { bounce, ease, onFrame, tick, tween } from '../world/anim';
import { Player } from '../world/player';
import { detectQuality, ToonRenderer } from '../world/renderer';
import { renderAvatarPortraits, type AvatarPortrait } from '../world/thumbs';
import { updateCutaways } from '../world/indoor';
import { Conversation, type ConversationScript } from './conversation';
import { addGlossary, addWordsToGlossary } from './glossary';
import { NavGrid } from './nav';
import { Room, type Look } from '../multiplayer/connection';
import { Crowd } from '../multiplayer/crowd';
import type { TaskInfo } from './content';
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
  /** The scene as the server and the rooms know it ('en/village'): each scene counts its own finds. */
  private readonly sceneKey: string;
  private readonly player: Player;
  private readonly marker: THREE.Mesh;
  private readonly sheet: WordSheet;
  private readonly panel: DialoguePanel;
  private readonly wordBook: WordBook;
  private readonly conversation: Conversation;
  private readonly progressPill: HTMLElement;
  private readonly cardsBadge: HTMLElement;
  private readonly portraits: Map<AvatarId, AvatarPortrait>;
  private readonly avatarButton: HTMLButtonElement;
  private readonly avatarMenu: HTMLElement;
  private readonly accountLine: HTMLElement;
  /** The learner's name in the character menu, to change it mid-visit. */
  private readonly menuName: NameField;
  private readonly menuLang: NativePicker;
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
  /** The scene's tasks (content.tasks), the list showing them, and the one picked now. */
  private readonly tasks: TaskInfo[];
  private readonly taskPanel: TaskPanel;
  private selectedTask: string | null = null;
  private taskPanelShown = false;
  /** Scratch vector for where each NPC's bubble lands on screen. */
  private readonly bubbleProbe = new THREE.Vector3();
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
    this.sceneKey = `${entry.lang}/${entry.id}`;

    const quality = detectQuality();
    this.canvas = h('canvas', { class: 'scene', 'aria-label': definition.canvasLabel });
    root.append(this.canvas);
    this.toonRenderer = new ToonRenderer(this.canvas, quality);

    // ── World ──
    // Before a first pick the fox stands in, unseen from the start camera's height.
    this.player = new Player(this.avatarId ?? DEFAULT_AVATAR);
    setLearnerVoice(this.learnerVoice(this.avatarId));
    // The scene's own panels (a shopping list) sit under the dialogue and word-book layers.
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
      // The distance is fixed; only the angle can be turned.
      enableZoom: false,
      minPolarAngle: camera.minPolarAngle,
      maxPolarAngle: camera.maxPolarAngle,
      rotateSpeed: 0.6,
    });
    this.holdDistance(true);

    // ── UI ──
    const labelRoot = h('div', { class: 'labels' });
    root.append(labelRoot);
    this.labels = new LabelLayer(labelRoot);

    this.progressPill = h('span', { class: 'pill', title: 'English words you have found in this scene' });
    this.cardsBadge = h('span', { class: 'badge' });
    this.portraits = renderAvatarPortraits();
    this.avatarButton = h('button', { class: 'avatar-btn', 'aria-label': 'Change character', 'aria-haspopup': 'true', onclick: () => this.toggleAvatarMenu() });
    this.avatarMenu = h(
      'div',
      { class: 'avatar-menu', role: 'menu', hidden: true },
      ...AVATARS.map((avatar) =>
        h(
          'button',
          { class: 'avatar-menu__item', role: 'menuitemradio', 'aria-label': avatar.name, 'data-avatar': avatar.id, onclick: () => this.chooseFromMenu(avatar.id) },
          h('img', { src: this.portraits.get(avatar.id)?.face, alt: '' }),
        ),
      ),
    );
    this.menuName = createNameField('name-menu', 'English name');
    // Who is signed in, under the characters; filled in once known.
    this.accountLine = h('div', { class: 'avatar-menu__account', hidden: true });
    this.menuLang = createNativePicker('Your language', (lang) => this.chooseNative(lang));
    this.menuLang.show(savedNative());
    this.avatarMenu.append(
      h('div', { class: 'avatar-menu__name' }, this.menuName.element),
      h('div', { class: 'avatar-menu__name' }, this.menuLang.element),
      h('div', { class: 'avatar-menu__name' }, h('div', { class: 'langs' }, h('p', { class: 'langs__label' }, 'Music'), createMusicChoices())),
      this.accountLine,
    );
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
          h('a', { class: 'logo', href: '/', title: 'All scenes' }, icon('back'), h('span', { class: 'logo__text' }, entry.title)),
          this.avatarButton,
          this.avatarMenu,
        ),
        h(
          'div',
          { class: 'topbar__right' },
          this.progressPill,
          h('button', { class: 'pill', onclick: () => this.openWordBook() }, icon('cards'), 'Cards', this.cardsBadge),
        ),
      ),
    );

    this.sheet = new WordSheet((word) => this.toast(`“${word.en}” is in your cards`));
    root.append(this.sheet.element);
    // What to do next (scenes with a story), under the top bar.
    this.objectiveElement = h('div', { class: 'objective', hidden: true, role: 'status' });
    root.append(this.objectiveElement);
    this.tasks = content.tasks;
    this.taskPanel = new TaskPanel(this.tasks, (task) => this.pickTask(task.id));
    root.append(this.taskPanel.element);
    // Start on the first task not done yet (any can be done first, though).
    const firstTask = this.firstUndoneTask() ?? this.tasks[0];
    if (firstTask) this.pickTask(firstTask.id);
    root.append(sceneUi);

    this.panel = new DialoguePanel({
      onReplay: () => this.conversation.replay('normal'),
      onSlow: () => this.conversation.replay('slow'),
      onLeave: () => this.conversation.stop(),
      // A word tapped in a line counts as found, like tapping the thing itself.
      onWord: (word) => {
        if (markSeen(this.sceneKey, word.id) && this.sceneWordIds.includes(word.id)) this.toast(`New word #${seenAmong(this.sceneKey, this.sceneWordIds)}: ${word.en}`);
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
        // The task just done stays done; offer the next one not done yet (any order is fine).
        const next = this.selectedTask && taskCount(this.sceneKey, this.selectedTask) > 0 ? this.firstUndoneTask() : undefined;
        if (next) this.pickTask(next.id);
        // Locked again before flying back; the flight lands exactly at that distance.
        this.holdDistance(true);
        this.flyCamera(this.followCameraPosition(), this.followTarget(), () => (this.following = true));
      },
    });

    this.wordBook = new WordBook(() => this.refreshHud());
    root.append(this.wordBook.element);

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
      this.renderTasks();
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
    const { back, side, up, distance } = this.built.camera;
    const facing = this.player.facing;
    const behind = new THREE.Vector3(-Math.sin(facing), 0, -Math.cos(facing)).multiplyScalar(back);
    const right = new THREE.Vector3(-Math.cos(facing), 0, Math.sin(facing)).multiplyScalar(side);
    // back / up / side give the direction; stretched to the fixed distance, or OrbitControls
    // would jump the camera there on its first update after a flight.
    const offset = behind.add(right).add(new THREE.Vector3(0, up, 0)).setLength(distance);
    return this.followTarget().add(offset);
  }

  /** Hold the orbit camera at the scene's fixed distance, or (in a conversation) let it stay
   *  wherever the NPC's talkCamera put it: the limits would otherwise pull it back out. */
  private holdDistance(held: boolean): void {
    const { distance } = this.built.camera;
    this.controls.minDistance = held ? distance : 0;
    this.controls.maxDistance = held ? distance : Infinity;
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
    const startName = createNameField('name-start', 'Your English name');
    // A missing name, or one that can't be used, keeps the card up with the hint showing.
    const enterButton = h('button', { class: 'btn btn--primary btn--block', onclick: () => startName.commit(true) && this.enter(start) });
    const signInButton = h('button', { class: 'btn btn--primary btn--block', onclick: () => void signIn() }, 'Sign in / sign up with email');
    // Secondary: Google doesn't open in mainland China, so email stays the main way in.
    const googleButton = h(
      'button',
      { class: 'btn btn--secondary btn--block start__google', onclick: () => void signIn('google') },
      h('img', { src: GOOGLE_MARK, alt: '', width: '18', height: '18' }),
      'Continue with Google',
    );
    const account = h('p', { class: 'start__account' });
    // Asked first: word cards give meanings in it.
    const startLang = createNativePicker('Your language', (lang) => {
      this.chooseNative(lang);
      refresh();
    });
    const items = AVATARS.map((avatar) =>
      h(
        'button',
        { class: 'picker__item', role: 'radio', 'aria-label': avatar.name, 'data-avatar': avatar.id, onclick: () => pick(avatar.id) },
        h('img', { src: this.portraits.get(avatar.id)?.face, alt: '' }),
      ),
    );
    // The first visit asks for a pick before entering; later visits keep the last one.
    let loading = true;
    const refresh = () => {
      const lang = savedNative();
      startLang.show(lang);
      for (const item of items) item.setAttribute('aria-checked', String(item.dataset.avatar === this.avatarId));
      enterButton.disabled = loading || lang === null || this.avatarId === null;
      enterButton.textContent = loading
        ? 'Loading your progress…'
        : lang === null
          ? 'Pick your language first'
          : this.avatarId === null
            ? 'Pick a character first'
            : intro.enter;
    };
    const pick = (id: AvatarId) => {
      this.setAvatar(id);
      refresh();
    };
    refresh();
    const pickGroup = h(
      'div',
      {},
      startLang.element,
      h('p', { class: 'start__label' }, 'Who are you?'),
      h('div', { class: 'picker', role: 'radiogroup', 'aria-label': 'Pick a character' }, ...items),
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
        h('a', { class: 'start__back', href: '/' }, icon('back'), 'Other scenes'),
      ),
    );
    this.root.append(start);

    // Signed out: only the sign-in button. Signed in: the way in, once the account's progress is
    // here; the pickers too if language, character or name are still missing (set up on the home
    // page, but this page can be opened straight from a link).
    const showSignedIn = (signedIn: boolean) => {
      pickGroup.hidden = !signedIn || loading || hasSetUp();
      enterButton.hidden = !signedIn;
      account.hidden = !signedIn;
      signInButton.hidden = signedIn;
      googleButton.hidden = signedIn;
      note.textContent = signedIn ? 'You can change character at the top left. Turn your sound on.' : 'Sign in to keep your progress, cards and character in your account, on any device.';
    };
    showSignedIn(false);
    signInButton.disabled = true;
    googleButton.disabled = true;
    signInButton.textContent = 'Checking your sign-in…';
    if (notice) this.toast(notice, 4000);
    void (async () => {
      const session = await openSession({
        onIdentity: (identity) => {
          this.showIdentity(identity, account);
          showSignedIn(true);
          refresh();
        },
        // Mid-visit expiry: keep playing on this device; the next sign-in merges it in.
        onExpiredLater: () => this.toast('Your sign-in expired. Progress is kept on this device and added to your account when you sign in again.', 5000),
      });
      signInButton.disabled = false;
      googleButton.disabled = false;
      signInButton.textContent = 'Sign in / sign up with email';
      if (session.state === 'signed-out') return;
      if (session.state === 'expired') {
        // Back to the sign-in buttons; what this browser holds merges in after signing in again.
        this.identity = null;
        this.accountLine.hidden = true;
        showSignedIn(false);
        note.textContent = 'Your sign-in expired. Please sign in again; progress on this device will be added to your account.';
        return;
      }
      if (!session.synced) this.toast("Couldn't load your progress from your account. This time it's kept on this device.", 4000);
      this.useAvatar(getAvatar(savedAvatar())?.id ?? null);
      // The account may have brought a name and a language.
      startName.reset();
      this.menuLang.show(savedNative());
      void this.loadTranslations();
      loading = false;
      pickGroup.hidden = hasSetUp();
      refresh();
    })();
  }

  /** The learner's own language, from the start card or the character menu. */
  private chooseNative(lang: NativeLang): void {
    saveNative(lang);
    this.menuLang.show(lang);
    void this.loadTranslations();
  }

  /** The scene's words in the learner's language, for word cards (once they have picked one). */
  private async loadTranslations(): Promise<void> {
    const lang = savedNative();
    if (!lang) return;
    const table = await this.definition.content.translations[lang]();
    // Another pick may have come in while this one loaded.
    if (savedNative() !== lang) return;
    setTranslations(lang, table);
    this.sheet.refresh();
  }

  private showIdentity(identity: Identity, startLine: HTMLElement): void {
    this.identity = identity;
    const who = identity.email ?? 'Signed in';
    const signOutButton = () => h('button', { class: 'btn btn--ghost btn--sm', onclick: () => void signOutNow() }, 'Sign out');
    startLine.replaceChildren(h('span', {}, who), signOutButton());
    this.accountLine.replaceChildren(h('span', { class: 'avatar-menu__email' }, who), signOutButton());
    this.accountLine.hidden = false;
  }

  private enter(start: HTMLElement): void {
    if (this.avatarId === null || !this.identity || savedNative() === null) return;
    // Speech has to be unlocked inside this tap on iOS, and the music started in it.
    unlockSpeech();
    startMusic();
    start.hidden = true;
    void loadVoices().then(() => {
      // Recordings cover every line; the browser's own voices are only the fallback.
      if (!hasRecordings() && (!speechSupported() || !hasEnglishVoice())) this.toast('This browser has no English voice, so lines are text only', 4000);
    });
    // Into the scene's room as the camera flies down: others see this learner from now on.
    this.room ??= new Room(this.identity.id, this.sceneKey, this.crowd);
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
    const shown = getAvatar(id ?? DEFAULT_AVATAR)!;
    this.player.setAvatar(shown.id);
    setLearnerVoice(this.learnerVoice(id));
    this.refreshAvatarButton();
  }

  /** The scene's own voice for the learner if it has one (the mother in the hospital). */
  private learnerVoice(id: AvatarId | null): string {
    return this.definition.content.learnerVoice ?? getAvatar(id ?? DEFAULT_AVATAR)!.voice;
  }

  private refreshAvatarButton(): void {
    const id = this.avatarId ?? DEFAULT_AVATAR;
    this.avatarButton.replaceChildren(h('img', { src: this.portraits.get(id)?.face, alt: '' }));
    this.avatarButton.hidden = !this.entered;
    this.avatarMenu.querySelectorAll<HTMLElement>('.avatar-menu__item').forEach((item) => {
      item.setAttribute('aria-checked', String(item.dataset.avatar === this.avatarId));
    });
  }

  private toggleAvatarMenu(): void {
    // Mid-conversation the character stays put (the camera is framed on them).
    if (this.conversation.isActive) {
      this.toast('Finish talking first, then change character');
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
    // No toast: the picture on the button changes with them.
    this.setAvatar(id);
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

    // On a trackpad a two-finger swipe turns the view, like a drag; a pinch (a wheel event with
    // ctrlKey) and a mouse wheel do nothing, as the camera can't zoom. A capture listener runs
    // before OrbitControls' own wheel handler on the canvas, so a swipe never reaches it.
    let trackpadGestureUntil = 0;
    this.canvas.addEventListener(
      'wheel',
      (event) => {
        // With zoom off OrbitControls no longer cancels a pinch, and the browser would zoom
        // the whole page instead.
        if (event.ctrlKey) {
          event.preventDefault();
          return;
        }
        if (!this.controls.enabled) return;
        const now = performance.now();
        // Browsers don't say what made a wheel event. Trackpads scroll sideways too, and in
        // Chrome and Safari their legacy wheelDeltaY is exactly -3 × deltaY (a mouse notch is
        // ±120); Firefox reports a mouse wheel in lines. Once a gesture looks like a trackpad,
        // its following events count as one too, so a swipe can't turn into a zoom halfway.
        const legacyDelta = (event as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
        const looksTrackpad =
          event.deltaX !== 0 || (legacyDelta !== undefined ? legacyDelta === -3 * event.deltaY : event.deltaMode === WheelEvent.DOM_DELTA_PIXEL);
        if (!looksTrackpad && now > trackpadGestureUntil) return;
        trackpadGestureUntil = now + 200;
        event.preventDefault();
        event.stopImmediatePropagation();
        // OrbitControls' own drag conversion, with the scroll deltas flipped: with natural
        // scrolling the fingers move against deltaX/deltaY, and the view should follow them.
        const turnPerPixel = (2 * Math.PI * this.controls.rotateSpeed) / this.canvas.clientHeight;
        this.controls.rotateLeft(-event.deltaX * turnPerPixel);
        this.controls.rotateUp(-event.deltaY * turnPerPixel);
      },
      { capture: true, passive: false },
    );

    const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    window.addEventListener('keydown', (event) => {
      if (!movementKeys.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (!this.wordBook.element.hidden) return;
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
        if (role && roleHit) this.showWordLabel(role, roleHit, markSeen(this.sceneKey, role.id));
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
      this.showWordLabel(word, hit, markSeen(this.sceneKey, word.id));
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
    const isNew = markSeen(this.sceneKey, word.id);
    if (hit) this.showWordLabel(word, hit, isNew);
    void speak(word.en);
    this.sheet.show(word);
    if (isNew) this.toast(`New word #${seenAmong(this.sceneKey, this.sceneWordIds)}: ${word.en}`);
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
      h('div', { class: 'label__box' }, h('span', { class: 'label__word', lang: 'en' }, word.en)),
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
      // The tag's anchor height is in the object's local units; account for its scale, and for
      // the inner scale of a small thing drawn bigger than life (toon.ts `enlarge`).
      offset *= hit.object.getWorldScale(new THREE.Vector3()).y * ((hit.object.userData.propScale as number | undefined) ?? 1);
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

  // ── Conversation / word book ───────────────────────────────────────────

  private startConversation(npc: Npc): void {
    this.sheet.hide();
    this.player.frozen = true;
    this.following = false;
    this.holdDistance(false);
    const { position, target } = npc.talkCamera(this.isPortrait);
    this.flyCamera(position, target);
    const task = this.taskFor(npc);
    if (task && task.id !== this.selectedTask) this.pickTask(task.id);
    this.conversation.start(npc.id, () => this.recordingTask(npc.conversation(task), task));
  }

  // ── Tasks ───────────────────────────────────────────────────────────

  private firstUndoneTask(): TaskInfo | undefined {
    return this.tasks.find((task) => taskCount(this.sceneKey, task.id) === 0);
  }

  /** Make a task the current one (the scene may move whoever gives it). */
  private pickTask(taskId: string): void {
    this.selectedTask = taskId;
    this.built.selectTask?.(taskId);
    this.renderTasks();
  }

  private renderTasks(): void {
    this.taskPanel.render(this.selectedTask, (taskId) => taskCount(this.sceneKey, taskId));
  }

  /** The task talking to `npc` starts: what they say they give now, else the current task if
   *  it is theirs, else their first one not done yet. */
  private taskFor(npc: Npc): TaskInfo | undefined {
    const theirs = this.tasks.filter((task) => task.npc === npc.id);
    if (theirs.length === 0) return undefined;
    const preferred =
      npc.task?.() ??
      theirs.find((task) => task.id === this.selectedTask)?.id ??
      theirs.find((task) => taskCount(this.sceneKey, task.id) === 0)?.id;
    return theirs.find((task) => task.id === preferred) ?? theirs[0];
  }

  /** A task counts once its conversation is finished, never when it is left halfway. */
  private recordingTask(script: ConversationScript, task: TaskInfo | undefined): ConversationScript {
    if (!task) return script;
    return {
      ...script,
      onFinish: () => {
        script.onFinish?.();
        completeTask(this.sceneKey, task.id, script.taskDetail);
        this.renderTasks();
      },
    };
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

  private openWordBook(): void {
    this.sheet.hide();
    this.wordBook.open();
  }

  private refreshHud(): void {
    this.progressPill.replaceChildren('Found ', h('b', {}, String(seenAmong(this.sceneKey, this.sceneWordIds))), ` / ${this.sceneWordIds.length}`);
    // How many words are in the word book.
    const saved = allCards().length;
    this.cardsBadge.textContent = String(saved);
    this.cardsBadge.classList.toggle('badge--zero', saved === 0);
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
      avatar: this.avatarId ?? DEFAULT_AVATAR,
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
    const taskGiver = this.tasks.find((task) => task.id === this.selectedTask)?.npc;
    for (const [id, bubble] of this.bubbles) {
      const npc = this.npcs.get(id)!;
      // Everyone can be talked to at any time, but only whoever gives the picked task, and
      // anyone close by and in view, says so: bubbles off the top of the screen are pinned to
      // its edge, where several would pile up over the top bar.
      const head = npc.rig.headTop.getWorldPosition(this.bubbleProbe).project(this.camera);
      // The bubble (about 46px tall) sits above the head: in view means it clears the top bar
      // (about 64px). A fixed height, since a hidden bubble measures 0 and would flicker.
      const headFromTop = (0.5 - head.y * 0.5) * this.root.clientHeight;
      const inView = Math.abs(head.x) <= 0.95 && head.z < 1 && headFromTop > 46 + 64;
      const nearby = inView && npc.position.distanceTo(this.player.position) < 7;
      bubble.hidden =
        !this.entered || this.conversation.isActive || this.goingToTalk !== null || !(npc.available?.() ?? true) || !(nearby || id === taskGiver);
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
    const showTasks = this.entered && !this.conversation.isActive;
    if (showTasks !== this.taskPanelShown) {
      this.taskPanelShown = showTasks;
      this.taskPanel.setVisible(showTasks);
    }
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
