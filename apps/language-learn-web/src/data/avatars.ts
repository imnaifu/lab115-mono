// The characters a learner can walk around as, and the Kokoro voice each one speaks with.
// Kept free of three.js so the audio generator (tools/voice) can read the voice list too.
// What each one looks like is world/looks.ts.

export type AvatarId = 'rabbit' | 'cat' | 'panda' | 'fox' | 'bear' | 'dog';

export interface Avatar {
  id: AvatarId;
  /** For screen readers: the pickers show only the pictures. */
  name: string;
  /** Kokoro voice for the learner's lines when playing as this character. */
  voice: string;
}

// Only the three voices the learner's lines are already recorded in.
export const AVATARS: Avatar[] = [
  { id: 'rabbit', name: 'Rabbit', voice: 'af_bella' },
  { id: 'cat', name: 'Cat', voice: 'af_bella' },
  { id: 'panda', name: 'Panda', voice: 'af_bella' },
  { id: 'fox', name: 'Fox', voice: 'am_puck' },
  { id: 'bear', name: 'Bear', voice: 'bm_george' },
  { id: 'dog', name: 'Dog', voice: 'am_puck' },
];

export const DEFAULT_AVATAR: AvatarId = 'rabbit';

// For a day the characters were people; those ids are still saved on some devices and
// accounts, and sent by learners on older pages. Each becomes the animal in its place.
const FORMER: Record<string, AvatarId> = {
  'woman-a': 'rabbit',
  'woman-b': 'cat',
  'woman-c': 'panda',
  'man-a': 'fox',
  'man-b': 'bear',
  'man-c': 'dog',
};

/** Word cards and words tapped in subtitles: everything not said by someone in a scene. */
export const NARRATOR_VOICE = 'af_heart';

export function getAvatar(id: string | null | undefined): Avatar | undefined {
  const current = id ? (FORMER[id] ?? id) : id;
  return AVATARS.find((avatar) => avatar.id === current);
}
