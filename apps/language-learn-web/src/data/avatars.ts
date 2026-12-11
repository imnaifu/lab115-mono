// The characters a learner can walk around as, and the Kokoro voice each one speaks with.
// Kept free of three.js so the audio generator (tools/voice) can read the voice list too.
// What each one looks like is world/looks.ts.

export type AvatarId = 'woman-a' | 'woman-b' | 'woman-c' | 'man-a' | 'man-b' | 'man-c';

export interface Avatar {
  id: AvatarId;
  /** For screen readers: the pickers show only the pictures. */
  name: string;
  /** Kokoro voice for the learner's lines when playing as this character. */
  voice: string;
}

// Only the three voices the learner's lines are already recorded in.
export const AVATARS: Avatar[] = [
  { id: 'woman-a', name: 'Woman with red hair', voice: 'af_bella' },
  { id: 'woman-b', name: 'Woman with black hair', voice: 'af_bella' },
  { id: 'woman-c', name: 'Woman with a hairband', voice: 'af_bella' },
  { id: 'man-a', name: 'Man with a beard', voice: 'am_puck' },
  { id: 'man-b', name: 'Man with a red beard', voice: 'bm_george' },
  { id: 'man-c', name: 'Man with a moustache', voice: 'am_puck' },
];

export const DEFAULT_AVATAR: AvatarId = 'woman-a';

// The animals the characters used to be, still saved on devices and accounts, and sent by
// other learners on older pages: each becomes the person with the same voice.
const FORMER: Record<string, AvatarId> = { fox: 'man-a', rabbit: 'woman-a', bear: 'man-b' };

/** Word cards and words tapped in subtitles: everything not said by someone in a scene. */
export const NARRATOR_VOICE = 'af_heart';

export function getAvatar(id: string | null | undefined): Avatar | undefined {
  const current = id ? (FORMER[id] ?? id) : id;
  return AVATARS.find((avatar) => avatar.id === current);
}
