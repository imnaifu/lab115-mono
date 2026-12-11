// Who wears what: the learner's six characters and the people in the scenes, all on the
// Blocky rig (blocky.ts). Heads are tiles of heads.png; clothes and the little things on
// them (a badge, a stethoscope, glasses) are painted.

import type { AvatarId } from '../data/avatars';
import type { Look, Outfit, Painter } from './blocky';

export interface Character {
  look: Look;
  /** What they wear every day (the learner's own clothes; the staff's work clothes). */
  outfit: Outfit;
}

// ── Painted details, on the front of the body unless said otherwise ──
// x runs from the character's right (0) to their left (1) as you face them.

/** A V-neck, edged in a darker trim, showing the skin at the throat. */
export const vNeck = (trim: string, skin: string) => (paint: Painter) => {
  paint.polygon('torso', 'pz', [[0.34, -0.02], [0.66, -0.02], [0.5, 0.24]], trim);
  paint.polygon('torso', 'pz', [[0.39, -0.02], [0.61, -0.02], [0.5, 0.17]], skin);
};

/** A name badge pinned on the left of the chest. */
export const badge = (colour: string) => (paint: Painter) => {
  paint.rect('torso', 'pz', 0.66, 0.24, 0.18, 0.11, colour);
  paint.rect('torso', 'pz', 0.69, 0.285, 0.12, 0.025, '#ffffff');
};

/** A cap over the hair (surgical scrubs). */
export const scrubCap = (colour: string) => (paint: Painter) => {
  paint.rect('head', 'py', -0.02, -0.02, 1.04, 1.04, colour);
  for (const face of ['px', 'nx', 'nz'] as const) paint.rect('head', face, -0.02, -0.02, 1.04, 0.3, colour);
  paint.rect('head', 'pz', -0.02, -0.02, 1.04, 0.2, colour);
};

/** Round-cornered glasses over the eyes; `eyeY` is the eyes' height on the face. */
export const glasses = (frame: string, eyeY: number) => (paint: Painter) => {
  for (const x of [0.3, 0.7]) {
    paint.line('head', 'pz', [[x - 0.1, eyeY - 0.07], [x + 0.1, eyeY - 0.07], [x + 0.1, eyeY + 0.07], [x - 0.1, eyeY + 0.07], [x - 0.1, eyeY - 0.07]], 0.025, frame);
  }
  paint.line('head', 'pz', [[0.4, eyeY - 0.02], [0.6, eyeY - 0.02]], 0.025, frame);
};

/** A stethoscope round the neck: both tubes down the chest, the chest piece at the end of one. */
export const stethoscope = (paint: Painter) => {
  const tube = '#44505c';
  paint.line('torso', 'pz', [[0.3, -0.02], [0.31, 0.3], [0.38, 0.44]], 0.035, tube);
  paint.line('torso', 'pz', [[0.7, -0.02], [0.69, 0.26]], 0.035, tube);
  paint.ellipse('torso', 'pz', 0.39, 0.46, 0.05, 0.045, '#c9ced6');
  paint.line('torso', 'nz', [[0.3, -0.02], [0.5, 0.06], [0.7, -0.02]], 0.035, tube);
};

/** A white coat's open front: the shirt between the lapels, buttons and pockets below. */
export const coatFront = (shirt: string) => (paint: Painter) => {
  const seam = '#d6d4cc';
  paint.polygon('torso', 'pz', [[0.36, -0.02], [0.64, -0.02], [0.56, 0.42], [0.44, 0.42]], shirt);
  paint.line('torso', 'pz', [[0.36, -0.02], [0.44, 0.42], [0.5, 0.5], [0.5, 1.02]], 0.02, seam);
  paint.line('torso', 'pz', [[0.64, -0.02], [0.56, 0.42], [0.5, 0.5]], 0.02, seam);
  paint.line('torso', 'pz', [[0.08, 0.66], [0.3, 0.66]], 0.02, seam);
  paint.line('torso', 'pz', [[0.7, 0.66], [0.92, 0.66]], 0.02, seam);
  // The coat's two front panels carry on down the legs.
  paint.line('legRight', 'pz', [[1, 0], [1, 0.4]], 0.05, seam);
  paint.line('legLeft', 'pz', [[0, 0], [0, 0.4]], 0.05, seam);
};

export const tie = (colour: string) => (paint: Painter) => {
  paint.polygon('torso', 'pz', [[0.46, 0.0], [0.54, 0.0], [0.56, 0.36], [0.5, 0.42], [0.44, 0.36]], colour);
};

export const bowTie = (colour: string) => (paint: Painter) => {
  paint.polygon('torso', 'pz', [[0.38, 0.0], [0.5, 0.06], [0.38, 0.12]], colour);
  paint.polygon('torso', 'pz', [[0.62, 0.0], [0.5, 0.06], [0.62, 0.12]], colour);
  paint.ellipse('torso', 'pz', 0.5, 0.06, 0.035, 0.035, colour);
};

/** A small gold star on the chest. */
export const starBadge = (paint: Painter) => {
  const points: [number, number][] = [];
  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const radius = i % 2 ? 0.035 : 0.08;
    points.push([0.76 + Math.cos(angle) * radius, 0.26 + Math.sin(angle) * radius * 0.9]);
  }
  paint.polygon('torso', 'pz', points, '#f2c94c');
};

/** A watch pinned upside down on the chest (nurses, midwives). */
export const fobWatch = (paint: Painter) => {
  paint.ellipse('torso', 'pz', 0.24, 0.3, 0.065, 0.06, '#f4f4f0');
  paint.ellipse('torso', 'pz', 0.24, 0.3, 0.035, 0.032, '#c9ced6');
};

/** A blouse showing down the front of an open cardigan, with a collar. */
export const cardigan = (blouse: string) => (paint: Painter) => {
  paint.rect('torso', 'pz', 0.38, -0.02, 0.24, 1.0, blouse);
  paint.polygon('torso', 'pz', [[0.36, -0.02], [0.5, 0.04], [0.42, 0.14]], '#ffffff');
  paint.polygon('torso', 'pz', [[0.64, -0.02], [0.5, 0.04], [0.58, 0.14]], '#ffffff');
  for (const y of [0.3, 0.5, 0.7]) paint.ellipse('torso', 'pz', 0.5, y, 0.025, 0.022, '#d8d2c6');
};

/** An ID card on a lanyard. */
export const idCard = (strap: string) => (paint: Painter) => {
  paint.line('torso', 'pz', [[0.34, -0.02], [0.3, 0.42]], 0.025, strap);
  paint.line('torso', 'pz', [[0.44, -0.02], [0.3, 0.42]], 0.025, strap);
  paint.rect('torso', 'pz', 0.22, 0.42, 0.16, 0.18, '#ffffff');
  paint.rect('torso', 'pz', 0.22, 0.42, 0.16, 0.05, strap);
};

/** A bib apron, tied at the back, down to the knees. */
export const apron = (colour: string) => (paint: Painter) => {
  paint.rect('torso', 'pz', 0.3, 0.06, 0.4, 0.3, colour);
  paint.rect('torso', 'pz', 0.14, 0.34, 0.72, 0.7, colour);
  paint.line('torso', 'pz', [[0.3, 0.07], [0.36, -0.02]], 0.04, colour);
  paint.line('torso', 'pz', [[0.7, 0.07], [0.64, -0.02]], 0.04, colour);
  for (const face of ['px', 'nx'] as const) paint.rect('torso', face, -0.02, 0.36, 1.04, 0.06, colour);
  paint.rect('torso', 'nz', 0.4, 0.34, 0.2, 0.08, colour);
  paint.rect('torso', 'pz', 0.32, 0.6, 0.36, 0.16, '#ffffff22');
  // The skirt of it, over the front of both legs.
  paint.rect('legRight', 'pz', 0.32, -0.02, 0.7, 0.45, colour);
  paint.rect('legLeft', 'pz', -0.02, -0.02, 0.7, 0.45, colour);
};

/** A scatter of dots all over the body and the gown's hem on the legs. */
export const gownPrint = (dot: string, trim: string) => (paint: Painter) => {
  for (const face of ['pz', 'nz', 'px', 'nx'] as const) {
    for (let i = 0; i < 9; i++) paint.ellipse('torso', face, ((i * 0.37 + 0.1) % 0.86) + 0.07, ((i * 0.53 + 0.15) % 0.8) + 0.12, 0.035, 0.03, dot);
  }
  for (const leg of ['legLeft', 'legRight'] as const) {
    for (const face of ['pz', 'nz', 'px', 'nx'] as const) {
      paint.ellipse(leg, face, 0.3, 0.12, 0.08, 0.025, dot);
      paint.ellipse(leg, face, 0.72, 0.26, 0.08, 0.025, dot);
    }
  }
  paint.polygon('torso', 'pz', [[0.32, -0.02], [0.68, -0.02], [0.5, 0.14]], trim);
};

const all = (...painters: ((paint: Painter) => void)[]) => (paint: Painter) => {
  for (const painter of painters) painter(paint);
};

// ── The learner ──

// Skin colours of the heads (tools/characters/make-heads.py).
const SKIN = {
  fair: '#f6d1a5',
  warm: '#f3cfa6',
  tan: '#cc8860',
  brown: '#c58a62',
  light: '#d39a72',
  dark: '#8d5641',
  deep: '#7f4f38',
};

export const AVATAR_CHARACTERS: Record<AvatarId, Character> = {
  'woman-a': {
    look: { head: 0, skin: SKIN.fair, longHair: '#995a41' },
    outfit: { top: '#9a7bd6', sleeves: 'short', trousers: '#5c7fb8', shoes: '#6b4a3a' },
  },
  'woman-b': {
    look: { head: 1, skin: SKIN.dark },
    outfit: { top: '#f2c14e', sleeves: 'long', trousers: '#3f4f6b', shoes: '#ece6dc' },
  },
  'woman-c': {
    look: { head: 2, skin: SKIN.warm },
    outfit: { top: '#e86f6f', sleeves: 'short', trousers: '#2f3a4f', shoes: '#2b2b2b' },
  },
  'man-a': {
    look: { head: 3, skin: SKIN.dark },
    outfit: { top: '#4f9d8f', sleeves: 'short', trousers: '#4a5a78', shoes: '#5a3d2c' },
  },
  'man-b': {
    look: { head: 4, skin: SKIN.fair },
    outfit: { top: '#5b8fd6', sleeves: 'long', trousers: '#8a6a4a', shoes: '#3a2e26' },
  },
  'man-c': {
    look: { head: 5, skin: SKIN.tan },
    outfit: { top: '#f0a35e', sleeves: 'short', trousers: '#3e4a5c', shoes: '#2a2420' },
  },
};

/** A hospital gown over the learner's own look: pale blue, dotted, bare legs and socks. */
export function gownOutfit(look: Look): Outfit {
  return {
    top: '#a9cbe3',
    sleeves: 'short',
    trousers: look.skin,
    shoes: '#f4f1ea',
    hem: 0.42,
    bareLegs: true,
    details: gownPrint('#6f9cc0', '#8fb6d3'),
  };
}

// ── The people in the scenes ──

export type PersonId = 'rosie' | 'linda' | 'maya' | 'grace' | 'lee' | 'patel' | 'brown';

const WHITE_COAT = '#f6f5f1';

export const PEOPLE: Record<PersonId, Character> = {
  // The fruit seller: a cream blouse under a green apron.
  rosie: {
    look: { head: 6, skin: SKIN.fair },
    outfit: { top: '#f1ebdf', sleeves: 'short', trousers: '#55799e', shoes: '#5a3d2c', details: apron('#7fa36f') },
  },
  // At the front desk: a lilac cardigan, glasses and an ID card.
  linda: {
    look: { head: 7, skin: SKIN.brown },
    outfit: {
      top: '#b7a4d8',
      sleeves: 'long',
      trousers: '#4b4f63',
      shoes: '#3a3230',
      details: all(cardigan('#f4efe6'), idCard('#5b6fa8'), glasses('#7a4b6c', 0.56)),
    },
  },
  // The nurse: teal scrubs.
  maya: {
    look: { head: 8, skin: SKIN.light },
    outfit: { top: '#5aa6a0', sleeves: 'short', trousers: '#5aa6a0', shoes: '#eef1f2', details: all(vNeck('#3f7f7a', SKIN.light), badge('#e0483e')) },
  },
  // The midwife: navy scrubs and a fob watch.
  grace: {
    look: { head: 9, skin: SKIN.deep, longHair: '#34303a' },
    outfit: { top: '#2f4a78', sleeves: 'short', trousers: '#2f4a78', shoes: '#1f2a3a', details: all(vNeck('#22385c', SKIN.deep), badge('#f2c94c'), fobWatch) },
  },
  // The anaesthetist: blue scrubs and a yellow surgical cap.
  lee: {
    look: { head: 10, skin: SKIN.fair },
    outfit: { top: '#7d9fd1', sleeves: 'short', trousers: '#7d9fd1', shoes: '#e5e7ea', details: all(vNeck('#5b7db0', SKIN.fair), badge('#2f5d8a'), scrubCap('#f2c94c')) },
  },
  // The obstetrician: a white coat over a blue shirt and red tie.
  patel: {
    look: { head: 11, skin: SKIN.dark },
    outfit: {
      top: WHITE_COAT,
      sleeves: 'long',
      trousers: '#3e4a5c',
      shoes: '#2a2420',
      hem: 0.4,
      details: all(coatFront('#8fb3e0'), tie('#b5473f'), stethoscope, badge('#2f5d8a')),
    },
  },
  // The paediatrician: a white coat, a bow tie and a star badge (his head has the glasses).
  brown: {
    look: { head: 12, skin: SKIN.fair },
    outfit: {
      top: WHITE_COAT,
      sleeves: 'long',
      trousers: '#5b4a3f',
      shoes: '#3a2e26',
      hem: 0.4,
      details: all(coatFront('#f2e3b0'), bowTie('#e86f5a'), stethoscope, starBadge),
    },
  },
};
