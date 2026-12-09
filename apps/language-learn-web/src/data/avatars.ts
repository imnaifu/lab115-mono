// The characters a learner can walk around as, and the Kokoro voice each one speaks with.
// Kept free of three.js so the audio generator (tools/voice) can read the voice list too.

export type AvatarId = 'fox' | 'rabbit' | 'bear';

export interface Avatar {
  id: AvatarId;
  /** Shown on the picker. */
  name: string;
  /** Kokoro voice for the learner's lines when playing as this character. */
  voice: string;
}

export const AVATARS: Avatar[] = [
  { id: 'fox', name: '狐狸', voice: 'am_puck' },
  { id: 'rabbit', name: '兔子', voice: 'af_bella' },
  { id: 'bear', name: '小熊', voice: 'bm_george' },
];

/** Word cards and words tapped in subtitles: everything not said by someone in a scene. */
export const NARRATOR_VOICE = 'af_heart';

export function getAvatar(id: string | null | undefined): Avatar | undefined {
  return AVATARS.find((avatar) => avatar.id === id);
}
