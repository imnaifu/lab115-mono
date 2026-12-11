// Speech. Every line the site knows about is pre-recorded with Kokoro (tools/voice) and
// played from /voice/<key>.mp3, so everyone hears the same voices whatever their device
// offers. Anything without a recording falls back to the browser's built-in voices
// (Web Speech API), whose quality varies a lot by device.

import { NARRATOR_VOICE } from './data/avatars';
import clipKeys from './data/voiceClips.json';
import { duckMusic } from './music';
import { voiceKey } from './voiceKey';

export type Speed = 'normal' | 'slow';
/** Who is speaking: the learner (in their character's voice), or a Kokoro voice id. */
export type Speaker = 'learner' | (string & {});

const RECORDED = new Set<string>(clipKeys);
// Recordings are slowed by playback rate; browsers keep the pitch while doing so.
const CLIP_RATE: Record<Speed, number> = { normal: 1, slow: 0.75 };
const CLIP_BASE = `${import.meta.env.BASE_URL}voice/`;

let learnerVoiceId = 'am_puck';

/** Which recorded voice the learner's own lines use (follows the chosen character). */
export function setLearnerVoice(voice: string): void {
  learnerVoiceId = voice;
}

function clipUrl(text: string, who: Speaker): string | null {
  const key = voiceKey(who === 'learner' ? learnerVoiceId : who, text);
  return RECORDED.has(key) ? `${CLIP_BASE}${key}.mp3` : null;
}

export function hasRecordings(): boolean {
  return RECORDED.size > 0;
}

// ── Recorded clips ──────────────────────────────────────────────────────

// One element for every clip: iOS lets an element play without a tap only after it has
// been played from one, so it is unlocked once (unlockSpeech) and then reused.
let player: HTMLAudioElement | null = null;
let finishCurrent: (() => void) | null = null;

function audioElement(): HTMLAudioElement {
  if (!player) {
    player = new Audio();
    player.preload = 'auto';
  }
  return player;
}

function playClip(url: string, speed: Speed): Promise<void> {
  stopSpeaking();
  const audio = audioElement();
  return new Promise<void>((resolve) => {
    let done = false;
    let timer = 0;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      audio.removeEventListener('ended', finish);
      audio.removeEventListener('error', finish);
      audio.removeEventListener('loadedmetadata', armTimeout);
      if (finishCurrent === finish) finishCurrent = null;
      resolve();
    };
    // 'ended' can go missing (tab hidden, decoder hiccup); never leave a conversation stuck.
    const armTimeout = () => {
      window.clearTimeout(timer);
      const seconds = Number.isFinite(audio.duration) ? audio.duration / CLIP_RATE[speed] + 1 : 8;
      timer = window.setTimeout(finish, seconds * 1000);
    };
    finishCurrent = finish;
    audio.addEventListener('ended', finish);
    audio.addEventListener('error', finish);
    audio.addEventListener('loadedmetadata', armTimeout);
    timer = window.setTimeout(finish, 8000);
    audio.src = url;
    // A new source resets playbackRate to the default, so set both.
    audio.defaultPlaybackRate = CLIP_RATE[speed];
    audio.playbackRate = CLIP_RATE[speed];
    audio.play().catch(finish);
  });
}

/** Warm the HTTP cache for lines that are about to be spoken (a conversation run). */
export function prefetch(lines: { text: string; who: Speaker }[]): void {
  for (const { text, who } of lines) {
    const url = clipUrl(text, who);
    if (url) void fetch(url, { priority: 'low' } as RequestInit).catch(() => undefined);
  }
}

// ── Browser voices (fallback) ───────────────────────────────────────────

const RATE: Record<Speed, number> = { normal: 0.92, slow: 0.62 };

// Substrings that usually mark the better neural/enhanced voices on each platform.
const GOOD_NAME_HINTS = ['natural', 'neural', 'premium', 'enhanced', 'online', 'google', 'samantha', 'ava', 'allison', 'aria', 'jenny'];

let otherVoice: SpeechSynthesisVoice | null = null;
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
  otherVoice = english[0] ?? null;
  learnerVoice = english.find((voice) => voice !== otherVoice && scoreVoice(voice) > 20) ?? otherVoice;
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
  return otherVoice !== null;
}

function speakWithBrowser(text: string, speed: Speed, who: Speaker): Promise<void> {
  if (!speechSupported()) return Promise.resolve();
  const utterance = new SpeechSynthesisUtterance(text);
  // The fallback has only two voices: the learner's, and one for everyone else.
  const voice = who === 'learner' ? learnerVoice : otherVoice;
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? 'en-US';
  utterance.rate = RATE[speed];
  utterance.pitch = who === 'learner' ? 0.95 : 1.05;

  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (finishCurrent === finish) finishCurrent = null;
      resolve();
    };
    finishCurrent = finish;
    utterance.onend = finish;
    utterance.onerror = finish;
    // onend is unreliable on some engines: ~13 characters per second at normal speed, plus
    // slack for engine start-up.
    const estimateMs = (text.length / 13) * 1000 * (1 / RATE[speed]) + 1500;
    setTimeout(finish, estimateMs);
    speechSynthesis.speak(utterance);
  });
}

// ── Public API ──────────────────────────────────────────────────────────

export function stopSpeaking(): void {
  const finish = finishCurrent;
  finishCurrent = null;
  if (player && !player.paused) player.pause();
  if (speechSupported()) speechSynthesis.cancel();
  // Resolve the interrupted line's promise so whoever awaited it (mouth, dialogue) moves on.
  finish?.();
}

let lineCount = 0;

/** Speak a line; resolves when it ends or is interrupted, never later than a timeout. */
export function speak(text: string, options: { speed?: Speed; who?: Speaker } = {}): Promise<void> {
  const speed = options.speed ?? 'normal';
  const who = options.who ?? NARRATOR_VOICE;
  const url = clipUrl(text, who);
  let line: Promise<void>;
  if (url) line = playClip(url, speed);
  else {
    stopSpeaking();
    line = speakWithBrowser(text, speed, who);
  }
  // The music steps back while English is spoken. A line cut off by the next one resolves
  // after that one has begun, so only the latest line may bring the music back up.
  const lineNumber = ++lineCount;
  duckMusic(true);
  return line.finally(() => {
    if (lineNumber === lineCount) duckMusic(false);
  });
}

// 0.05 s of 8-bit silence, played from inside the first tap.
const SILENCE = 'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA';

/** iOS only lets audio start from inside a user gesture; call this from the first tap. */
export function unlockSpeech(): void {
  const audio = audioElement();
  audio.src = SILENCE;
  audio.play().catch(() => undefined);
  if (!speechSupported()) return;
  const silent = new SpeechSynthesisUtterance(' ');
  silent.volume = 0;
  speechSynthesis.speak(silent);
}
