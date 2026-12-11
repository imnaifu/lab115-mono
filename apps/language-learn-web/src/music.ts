// Background music, on the home page and in the scenes: two gentle piano pieces by Kistol,
// "Bluebonnet" and "Forget-me-not" (OpenGameArt, CC0), taking turns. Soft under everything,
// softer still while an English line is spoken, stopped while the tab is hidden; the learner can
// turn it off.
//
// Played through Web Audio rather than straight from the <audio> element: iOS ignores an
// element's volume, so a gain node is the only way to keep it quiet there. (On iOS that also
// means the silent switch mutes the music, while spoken lines still play.)

// A changed piece gets a new file name: Cloudflare keeps serving the old file under the old one.
const TRACKS = ['bluebonnet', 'forget-me-not'].map((name) => `${import.meta.env.BASE_URL}music/${name}.mp3`);
const VOLUME = 0.2;
const DUCKED = 0.07;
/** Fade at the end of a piece (into the next one) and when the music is turned on. */
const FADE_SECONDS = 2.5;
// Off or on is this device's choice, so it is kept here, not with the synced progress.
const ON_KEY = 'english-village.music.v1';
// The home page and each scene are separate pages: the next one picks up the piece where this
// one left it.
const POSITION_KEY = 'english-village.music-at.v1';

let audio: HTMLAudioElement | null = null;
let context: AudioContext | null = null;
let gain: GainNode | null = null;
let track = 0;
let ducked = false;
/** The last seconds of a piece, fading out before the next one starts. */
let ending = false;
let pauseTimer = 0;
let releaseTimer = 0;

export function musicOn(): boolean {
  try {
    return localStorage.getItem(ON_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setMusicOn(on: boolean): void {
  try {
    localStorage.setItem(ON_KEY, on ? 'on' : 'off');
  } catch {
    // Private mode: it still applies to this page.
  }
  update(on ? FADE_SECONDS : 0.6);
}

/** Start the music with the first tap or key press on the page: browsers only let audio start
 *  from one. (pointerup, not pointerdown: on iOS a touch counts as the learner's only once the
 *  finger lifts.) */
export function startMusicOnFirstTap(): void {
  const start = () => {
    document.removeEventListener('pointerup', start, true);
    document.removeEventListener('keydown', start, true);
    startMusic();
  };
  document.addEventListener('pointerup', start, true);
  document.addEventListener('keydown', start, true);
}

/** Start the music (if it is on). Call from inside a tap: browsers only start audio from one. */
export function startMusic(): void {
  if (audio) {
    update(FADE_SECONDS);
    return;
  }
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return;
  context = new Context();
  gain = context.createGain();
  gain.gain.value = 0;
  gain.connect(context.destination);
  const element = new Audio();
  element.preload = 'auto';
  context.createMediaElementSource(element).connect(gain);
  audio = element;

  const saved = savedPosition();
  track = saved?.track ?? 0;
  load(saved?.time ?? 0);
  element.addEventListener('timeupdate', fadeOutNearEnd);
  element.addEventListener('ended', playNext);
  document.addEventListener('visibilitychange', () => {
    savePosition();
    update(document.hidden ? 0 : FADE_SECONDS);
  });
  window.addEventListener('pagehide', savePosition);
  // Coming back to the tab, or iOS breaking off audio (a call), can leave the music stopped
  // where it may only start again from a tap: the next tap anywhere restarts it.
  document.addEventListener(
    'pointerup',
    () => {
      if (wanted() && (element.paused || context?.state !== 'running')) update(FADE_SECONDS);
    },
    true,
  );
  update(FADE_SECONDS);
}

/** Quieter while English is spoken: down quickly, and back up only after a pause, so the short
 *  gaps between the lines of a conversation stay quiet. */
export function duckMusic(on: boolean): void {
  window.clearTimeout(releaseTimer);
  if (on) {
    ducked = true;
    settle(0.3);
  } else {
    releaseTimer = window.setTimeout(() => {
      ducked = false;
      settle(2);
    }, 900);
  }
}

function wanted(): boolean {
  return audio !== null && musicOn() && !document.hidden;
}

/** Move the volume to where it should be, over about `seconds`. */
function settle(seconds: number): void {
  if (!context || !gain) return;
  const target = !wanted() || ending ? 0 : ducked ? DUCKED : VOLUME;
  const now = context.currentTime;
  gain.gain.cancelScheduledValues(now);
  // An exponential approach: a third of the time is one time constant, so ~95% by `seconds`.
  if (seconds <= 0) gain.gain.setValueAtTime(target, now);
  else gain.gain.setTargetAtTime(target, now, seconds / 3);
}

/** Play or stop to match the setting and the tab, fading over `seconds`. */
function update(seconds: number): void {
  if (!audio) return;
  const element = audio;
  window.clearTimeout(pauseTimer);
  if (wanted()) {
    void context?.resume();
    if (element.paused) element.play().catch(() => undefined);
  } else {
    // Let it fade out first, so turning it off doesn't click.
    pauseTimer = window.setTimeout(() => element.pause(), seconds * 1000);
  }
  settle(seconds);
}

function load(startAt: number): void {
  if (!audio) return;
  ending = false;
  audio.src = TRACKS[track];
  if (startAt > 0) {
    const element = audio;
    element.addEventListener('loadedmetadata', () => (element.currentTime = startAt), { once: true });
  }
}

function fadeOutNearEnd(): void {
  if (!audio || ending || !Number.isFinite(audio.duration)) return;
  if (audio.duration - audio.currentTime < FADE_SECONDS) {
    ending = true;
    settle(FADE_SECONDS * 0.8);
  }
}

function playNext(): void {
  track = (track + 1) % TRACKS.length;
  load(0);
  // The last piece has faded out to (nearly) nothing, so the new one fades in from there.
  update(FADE_SECONDS);
}

function savePosition(): void {
  if (!audio) return;
  try {
    sessionStorage.setItem(POSITION_KEY, JSON.stringify({ track, time: audio.currentTime }));
  } catch {
    // Nothing to keep it in: the next scene starts from the top.
  }
}

function savedPosition(): { track: number; time: number } | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(POSITION_KEY) ?? 'null') as { track?: unknown; time?: unknown } | null;
    if (!saved || typeof saved.track !== 'number' || typeof saved.time !== 'number') return null;
    if (!Number.isInteger(saved.track) || saved.track < 0 || saved.track >= TRACKS.length || !(saved.time >= 0)) return null;
    return { track: saved.track, time: saved.time };
  } catch {
    return null;
  }
}
