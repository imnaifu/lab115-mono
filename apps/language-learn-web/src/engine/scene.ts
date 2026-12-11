// What a scene gives the engine (engine/game.ts). A scene is a folder in src/scenes/ with a
// content.ts (words and lines, no 3D) and an index.ts whose default export is a
// SceneDefinition; scenes/catalog.ts lists them. The engine supplies everything shared:
// the learner's character, camera, tapping, labels, word cards (the word book), conversations,
// sign-in and sync.

import type * as THREE from 'three';
import type { Quality } from '../world/renderer';
import type { BoxCollider, CircleCollider, Ground, Player } from '../world/player';
import type { SceneContent, TaskInfo } from './content';
import type { ConversationScript } from './conversation';
import type { NavBounds } from './nav';
import type { Cutaway } from '../world/indoor';

/** Someone in the scene the learner can talk to (their name and voice are in content.npcs). */
export interface NpcRig {
  /** Tapping anything in it talks to them. */
  group: THREE.Group;
  /** Above their head, for the "talk to …" bubble. */
  headTop: THREE.Object3D;
  setTalking(talking: boolean): void;
  wave(): void;
  nod(): void;
  shake(): void;
}

export interface Npc {
  /** Matches an entry in content.npcs. */
  id: string;
  rig: NpcRig;
  /** Where they stand; the learner turns to face this before talking. */
  position: THREE.Vector3;
  /** Where the learner walks to talk to them. */
  talkSpot: THREE.Vector3;
  /** Waypoints on the way to talkSpot from where the learner is (to go round a counter). */
  route?(from: THREE.Vector3): THREE.Vector3[];
  /** The camera while talking. Portrait screens are narrow and need a different framing. */
  talkCamera(portrait: boolean): { position: THREE.Vector3; target: THREE.Vector3 };
  /** Their speech-bubble label, e.g. "和 Rosie 说话". */
  bubble: string;
  /** Whether they have something to say now (no bubble if not). */
  available?(): boolean;
  /** What they are ("nurse"): tapping them when they have nothing to say teaches it. */
  wordId?: string;
  /** Which of their tasks they would give now, when they have several (Maya: the room she is
   *  in). Missing: the one picked in the task list if it is theirs, else their first not done. */
  task?(): string;
  /** A fresh conversation, each time the learner talks to them; `task` is the one being done. */
  conversation(task?: TaskInfo): ConversationScript;
}

export interface CameraSettings {
  /** The follow camera, relative to the player's chest: behind, above, to the right. */
  back: number;
  up: number;
  side: number;
  /** How far the orbit camera stays from the player's chest. Fixed: the learner can't zoom;
   *  only a conversation brings it closer (to the NPC's talkCamera). */
  distance: number;
  /** How far the learner can tilt the orbit camera. */
  minPolarAngle: number;
  maxPolarAngle: number;
  /** Field of view; portrait screens get a wider one so the scene still fits. */
  fov: { landscape: number; portrait: number };
}

export interface BuildContext {
  quality: Quality;
  /** Everything solid goes here. */
  scene: THREE.Scene;
  /** Drawn after the outline pass, without outlines (grass blades, markers). */
  overlay: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  player: Player;
  /** The page's overlay UI, for panels of the scene's own (a shopping list). */
  ui: HTMLElement;
  /** Whether a conversation is going on (NPCs look at the learner then). */
  isTalking(): boolean;
  /** Put the camera straight back behind the learner (after moving them in a cut). */
  snapCamera(): void;
}

/** What to do next, under the top bar, with an optional button ("从头再来"). */
export interface Objective {
  text: string;
  action?: { label: string; onClick(): void };
}

export interface BuiltScene {
  ground: Ground;
  circles: CircleCollider[];
  boxes: BoxCollider[];
  spawn: { x: number; z: number; facing: number };
  /** The camera on the start card, before it flies down behind the learner. */
  startCamera: THREE.Vector3;
  camera: CameraSettings;
  /** Big things (ground, sky, buildings): their label goes where they were tapped, this
   *  high above that point, instead of at the object's origin. */
  labelAtHit: ReadonlyMap<string, number>;
  /** Too big (or silly) to hop when tapped. */
  noBounce: ReadonlySet<string>;
  /** Tapping these inside the walkable area means "walk there". */
  groundWords: ReadonlySet<string>;
  npcs: Npc[];
  /** Rooms: walking goes round walls and furniture inside these bounds (engine/nav.ts). */
  nav?: NavBounds;
  /** Walls that drop to a stub when they stand between the camera and the learner. */
  cutaways?: Cutaway[];
  /** What to do next, shown under the top bar; null for nothing. */
  objective?(): Objective | null;
  /** The learner picked a task in the task list (to move whoever gives it, say). */
  selectTask?(taskId: string): void;
  /** Called every frame, after the player has moved. */
  update?(delta: number): void;
  /**
   * For other learners in the scene (multiplayer): what this learner has in their arms and on
   * their wrist, as kinds of thing ("baby", "bracelet"); `prop` makes one for showing on someone
   * else. Scenes where nothing is carried leave both out.
   */
  carrying?(): { held?: string; wrist?: string };
  prop?(kind: string): THREE.Object3D | null;
}

export interface SceneDefinition {
  content: SceneContent;
  /** The start card: English title (the first part gets the yellow highlight), a line
   *  about the scene, how to play it, and the label of the button that goes in. */
  intro: { title: [string, string]; sub: string; steps: string[]; enter: string };
  /** For screen readers: what the 3D view shows. */
  canvasLabel: string;
  build(context: BuildContext): BuiltScene;
}
