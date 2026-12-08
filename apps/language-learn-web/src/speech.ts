// English text-to-speech through the browser's built-in voices (Web Speech API).
// Voice quality varies a lot by device, so we rank the available English voices and pick
// the most natural-sounding one, with a second, different voice for the learner's lines.

export type Speed = 'normal' | 'slow';

const RATE: Record<Speed, number> = { normal: 0.92, slow: 0.62 };

// Substrings that usually mark the better neural/enhanced voices on each platform.
const GOOD_NAME_HINTS = ['natural', 'neural', 'premium', 'enhanced', 'online', 'google', 'samantha', 'ava', 'allison', 'aria', 'jenny'];

let vendorVoice: SpeechSynthesisVoice | null = null;
let learnerVoice: SpeechSynthesisVoice | null = null;
let voicesReady: Promise<void> | null = null;

function scoreVoice(voice: SpeechSynthesisVoice): number {
  const name = voice.name.toLowerCase();
  let score = 0;
  if (voice.lang === 'en-US') score += 30;
  else if (voice.lang === 'en-GB') score += 24;
  else if (voice.lang.startsWith('en')) score += 15;
  for (const hint of GOOD_NAME_HINTS) if (name.includes(hint)) score += 10;
  // macOS ships joke voices (Bubbles, Zarvox…) under en-US; never pick those.
  if (/(bubbles|zarvox|whisper|bells|boing|cellos|organ|trinoids|bad news|good news|jester|superstar|wobble|albert|fred|junior|ralph|kathy|princess)/.test(name)) score -= 100;
  if (voice.localService) score += 2;
  return score;
}

function pickVoices(): void {
  const english = speechSynthesis
    .getVoices()
    .filter((voice) => voice.lang.toLowerCase().startsWith('en'))
    .sort((a, b) => scoreVoice(b) - scoreVoice(a));
  vendorVoice = english[0] ?? null;
  learnerVoice = english.find((voice) => voice !== vendorVoice && scoreVoice(voice) > 20) ?? vendorVoice;
}

export function speechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Resolves once the voice list is known (it loads asynchronously in Chrome). */
export function loadVoices(): Promise<void> {
  if (!speechSupported()) return Promise.resolve();
  if (voicesReady) return voicesReady;
  voicesReady = new Promise<void>((resolve) => {
    const finish = () => {
      pickVoices();
      resolve();
    };
    if (speechSynthesis.getVoices().length > 0) {
      finish();
      return;
    }
    speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    // Some browsers never fire voiceschanged; don't hang the UI on them.
    setTimeout(finish, 1500);
  });
  return voicesReady;
}

export function hasEnglishVoice(): boolean {
  return vendorVoice !== null;
}

export function stopSpeaking(): void {
  if (speechSupported()) speechSynthesis.cancel();
}

/**
 * Speak a line; resolves when it ends (or is interrupted). Resolution never waits forever:
 * onend is unreliable on some engines, so a length-based timeout backs it up.
 */
export function speak(text: string, options: { speed?: Speed; who?: 'vendor' | 'learner' } = {}): Promise<void> {
  if (!speechSupported()) return Promise.resolve();
  const speed = options.speed ?? 'normal';
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  const voice = options.who === 'learner' ? learnerVoice : vendorVoice;
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? 'en-US';
  utterance.rate = RATE[speed];
  utterance.pitch = options.who === 'learner' ? 0.95 : 1.05;

  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    // ~ 13 characters per second at normal speed, plus slack for engine start-up.
    const estimateMs = (text.length / 13) * 1000 * (1 / RATE[speed]) + 1500;
    setTimeout(finish, estimateMs);
    speechSynthesis.speak(utterance);
  });
}

/** iOS only lets speech start from inside a user gesture; call this from the first tap. */
export function unlockSpeech(): void {
  if (!speechSupported()) return;
  const silent = new SpeechSynthesisUtterance(' ');
  silent.volume = 0;
  speechSynthesis.speak(silent);
}
