// Music and sound effects, all synthesised here: nothing to download and nothing to license.
// Browsers only let a page make sound after a tap, so everything waits for the first one.
import { useSyncExternalStore } from 'react';

export type Sound = 'tap' | 'add' | 'less' | 'coin' | 'charge' | 'warp' | 'land' | 'profit' | 'loss' | 'alarm' | 'upgrade' | 'news' | 'error';
type Channel = 'music' | 'sound';
const KEYS: Record<Channel, string> = { music: 'space-trader-music', sound: 'space-trader-sound' };
const VOLUME: Record<Channel, number> = { music: 0.9, sound: 1.4 };
/** Seconds each chord lasts. */
const BAR = 8;

const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);
type Tone = { note: number; to?: number; at: number; length: number; volume: number; shape?: OscillatorType; attack?: number };

/** One note that swells to its volume and dies away; with `to`, it slides there. */
function tone(audio: BaseAudioContext, out: AudioNode, { note, to, at, length, volume, shape = 'sine', attack = 0.006 }: Tone): OscillatorNode {
  const source = new OscillatorNode(audio, { type: shape, frequency: hertz(note) });
  const level = new GainNode(audio, { gain: 0 });
  if (to !== undefined) source.frequency.exponentialRampToValueAtTime(hertz(to), at + length);
  source.frequency.setValueAtTime(hertz(note), at);
  level.gain.setValueAtTime(0.0001, at);
  level.gain.exponentialRampToValueAtTime(volume, at + attack);
  level.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(level).connect(out);
  source.start(at);
  source.stop(at + length + 0.05);
  return source;
}

/** Air rushing past: noise through a filter that sweeps from one pitch to another. */
function rush(audio: BaseAudioContext, out: AudioNode, at: number, length: number, from: number, to: number, volume: number): void {
  const buffer = new AudioBuffer({ length: Math.ceil(audio.sampleRate * length), sampleRate: audio.sampleRate });
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(audio, { buffer });
  const filter = new BiquadFilterNode(audio, { type: 'bandpass', Q: 1.4, frequency: from });
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  const level = new GainNode(audio, { gain: 0 });
  level.gain.setValueAtTime(0.0001, at);
  level.gain.exponentialRampToValueAtTime(volume, at + length * 0.55);
  level.gain.exponentialRampToValueAtTime(0.0001, at + length);
  source.connect(filter).connect(level).connect(out);
  source.start(at);
}

/** Plays a sound at a time; hands back what has to be stopped to cut it short. */
export function schedule(audio: BaseAudioContext, out: AudioNode, sound: Sound, at: number): OscillatorNode[] {
  const notes = (list: number[], gap: number, rest: Omit<Tone, 'note' | 'at'>) => list.map((note, i) => tone(audio, out, { note, at: at + i * gap, ...rest }));
  switch (sound) {
    case 'tap': return notes([84], 0, { length: 0.05, volume: 0.12 });
    case 'add': return notes([72, 79], 0.05, { length: 0.11, volume: 0.22, shape: 'triangle' });
    case 'less': return notes([76, 69], 0.05, { length: 0.11, volume: 0.2, shape: 'triangle' });
    case 'coin': return notes([88, 93], 0.07, { length: 0.28, volume: 0.2, shape: 'triangle' });
    // As long as the button has to be held.
    case 'charge': return [tone(audio, out, { note: 40, to: 64, at, length: 1.05, volume: 0.26, shape: 'sawtooth', attack: 0.8 }), tone(audio, out, { note: 52, to: 76, at, length: 1.05, volume: 0.16, attack: 0.8 })];
    case 'warp':
      rush(audio, out, at, 1.3, 300, 5200, 0.55);
      return [tone(audio, out, { note: 45, to: 81, at, length: 0.9, volume: 0.24, attack: 0.5 }), tone(audio, out, { note: 38, to: 26, at: at + 0.7, length: 0.9, volume: 0.5 })];
    case 'land':
      rush(audio, out, at, 0.7, 1800, 260, 0.2);
      return notes([67, 72, 76], 0.13, { length: 0.6, volume: 0.2, shape: 'triangle' });
    case 'profit': return [...notes([72, 76, 79, 84, 88], 0.09, { length: 0.5, volume: 0.22, shape: 'triangle' }), tone(audio, out, { note: 96, at: at + 0.5, length: 0.9, volume: 0.1 })];
    case 'loss': return notes([67, 63, 58], 0.19, { length: 0.5, volume: 0.2, shape: 'triangle' });
    case 'alarm': return notes([74, 68, 74, 68], 0.17, { length: 0.17, volume: 0.13, shape: 'square' });
    case 'upgrade': return notes([60, 67, 72, 79], 0.07, { length: 0.36, volume: 0.22, shape: 'triangle' });
    case 'news': return notes([81, 86], 0.12, { length: 0.4, volume: 0.13 });
    case 'error': return notes([55, 52], 0.1, { length: 0.16, volume: 0.24, shape: 'triangle' });
  }
}

/** Dm9, B♭maj7, Fmaj9, C6, Gm9, B♭maj7, Dm9, Asus: bass note first. */
const CHORDS = [[38, 57, 60, 64, 65], [34, 57, 58, 62, 65], [41, 55, 57, 60, 64], [36, 55, 57, 60, 64], [31, 57, 58, 62, 65], [34, 53, 57, 58, 62], [38, 53, 57, 60, 64], [33, 52, 57, 59, 64]];
/** One chord of the background music: a slow pad, a bass note, and a few bells dropped in at random. */
export function playBar(audio: BaseAudioContext, out: AudioNode, bar: number, at: number): void {
  const [bass, ...chord] = CHORDS[bar % CHORDS.length];
  const soft = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 900, Q: 0.4 });
  soft.connect(out);
  for (const note of chord) for (const detune of [-5, 5]) {
    const source = new OscillatorNode(audio, { type: 'sawtooth', frequency: hertz(note), detune });
    const level = new GainNode(audio, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(0.028, at + 3);
    level.gain.setValueAtTime(0.028, at + BAR - 1);
    level.gain.linearRampToValueAtTime(0, at + BAR + 2.5);
    source.connect(level).connect(soft);
    source.start(at);
    source.stop(at + BAR + 2.6);
  }
  tone(audio, out, { note: bass + 12, at, length: BAR, volume: 0.13, attack: 0.6 });
  for (let beat = 0; beat < 8; beat++) {
    if (Math.random() < 0.5) tone(audio, out, { note: chord[Math.floor(Math.random() * chord.length)] + (Math.random() < 0.3 ? 24 : 12), at: at + beat + 0.02, length: 2.4, volume: 0.035 + Math.random() * 0.035, attack: 0.01 });
  }
}
/** The music's way out, with an echo that makes the room feel large. */
export function musicBus(audio: BaseAudioContext, out: AudioNode): AudioNode {
  const bus = new GainNode(audio, { gain: 1 });
  const echo = new DelayNode(audio, { delayTime: 0.75, maxDelayTime: 1 });
  const again = new GainNode(audio, { gain: 0.42 });
  bus.connect(out);
  bus.connect(echo).connect(again).connect(echo);
  again.connect(out);
  return bus;
}

const on: Record<Channel, boolean> = { music: localStorage.getItem(KEYS.music) !== 'off', sound: localStorage.getItem(KEYS.sound) !== 'off' };
const listeners = new Set<() => void>();
let live: { audio: AudioContext; music: AudioNode; gains: Record<Channel, GainNode> } | null = null;
let bar = 0;
let nextBar = 0;

function keepPlaying(): void {
  if (!live || live.audio.state !== 'running' || !on.music) return;
  const { audio, music } = live;
  // Behind after a pause or on starting: begin again from now.
  if (nextBar < audio.currentTime) nextBar = audio.currentTime + 0.1;
  if (nextBar - audio.currentTime < 2) {
    playBar(audio, music, bar++, nextBar);
    nextBar += BAR;
  }
}
function wake(): void {
  if (!on.music && !on.sound) return;
  if (!live) {
    const audio = new AudioContext();
    // Keeps several sounds at once from clipping.
    const limit = new DynamicsCompressorNode(audio, { threshold: -14, ratio: 6 });
    limit.connect(audio.destination);
    const gains = { music: new GainNode(audio, { gain: on.music ? VOLUME.music : 0 }), sound: new GainNode(audio, { gain: on.sound ? VOLUME.sound : 0 }) };
    gains.music.connect(limit);
    gains.sound.connect(limit);
    live = { audio, gains, music: musicBus(audio, gains.music) };
    setInterval(keepPlaying, 500);
  }
  if (live.audio.state !== 'running' && !document.hidden) void live.audio.resume().then(keepPlaying, () => undefined);
}

/** Plays a sound now, if sounds are on and the page may make any. Returns how to cut it short. */
export function play(sound: Sound): () => void {
  if (!live || !on.sound || live.audio.state !== 'running') return () => undefined;
  const { audio, gains } = live;
  const playing = schedule(audio, gains.sound, sound, audio.currentTime + 0.01);
  return () => playing.forEach((source) => source.stop());
}

export function setChannel(channel: Channel, wanted: boolean): void {
  on[channel] = wanted;
  localStorage.setItem(KEYS[channel], wanted ? 'on' : 'off');
  wake();
  live?.gains[channel].gain.setTargetAtTime(wanted ? VOLUME[channel] : 0, live.audio.currentTime, 0.15);
  listeners.forEach((listener) => listener());
}
export const useChannel = (channel: Channel) => useSyncExternalStore((listener) => { listeners.add(listener); return () => listeners.delete(listener); }, () => on[channel]);

/** Called once: every button clicks, or makes the sound its data-sound names; data-sound="" keeps it quiet. */
export function listen(): void {
  for (const event of ['pointerup', 'keyup']) document.addEventListener(event, wake);
  document.addEventListener('click', (event) => {
    wake();
    const button = event.target instanceof Element ? event.target.closest<HTMLElement>('button, .planet') : null;
    const sound = button?.dataset.sound ?? 'tap';
    if (button && sound) play(sound as Sound);
  });
  // Silent while another app or tab is in front.
  document.addEventListener('visibilitychange', () => { if (document.hidden) void live?.audio.suspend(); else if (live) wake(); });
}
