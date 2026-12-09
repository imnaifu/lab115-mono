// Records every line the site can say with Kokoro TTS (https://huggingface.co/hexgrad/Kokoro-82M,
// Apache-2.0) into public/voice/<key>.mp3 and lists the keys in src/data/voiceClips.json.
// Only new lines are recorded; recordings nothing uses any more are deleted.
//
//   npm --prefix tools/voice install   (once; downloads the model on first run, ~300 MB)
//   npm run voice
//
// Needs ffmpeg on PATH (mp3 encoding and trimming the silence Kokoro leaves around a line).

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const APP_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const OUT_DIR = join(APP_ROOT, 'public/voice');
const LIST_FILE = join(APP_ROOT, 'src/data/voiceClips.json');

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (spawnSync('ffmpeg', ['-version']).status !== 0) fail('ffmpeg not found: install it first (brew install ffmpeg).');

// The line lists and the key function live in the app's TypeScript; load them through Vite
// so this script and the browser use exactly the same code. Each scene's content.ts is free
// of three.js, so it loads in Node.
const vite = await createServer({ root: APP_ROOT, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false } });
const { SCENES } = await vite.ssrLoadModule('/src/scenes/catalog.ts');
const { spokenTexts } = await vite.ssrLoadModule('/src/engine/content.ts');
const { AVATARS, NARRATOR_VOICE } = await vite.ssrLoadModule('/src/data/avatars.ts');
const { voiceKey } = await vite.ssrLoadModule('/src/voiceKey.ts');
const spoken = [];
for (const scene of SCENES) spoken.push(spokenTexts(await scene.content(), NARRATOR_VOICE));
await vite.close();

const jobs = new Map(); // key → { voice, text }
const add = (voice, text) => {
  const key = voiceKey(voice, text);
  // First spelling wins: "Good" from a subtitle reads better than a lower-cased "good".
  if (!jobs.has(key)) jobs.set(key, { voice, text });
};
for (const { byVoice, learner } of spoken) {
  for (const [voice, texts] of byVoice) for (const text of texts) add(voice, text);
  // The learner's lines, in every character's voice (it can be switched at any time).
  for (const avatar of AVATARS) for (const text of learner) add(avatar.voice, text);
}

mkdirSync(OUT_DIR, { recursive: true });
const missing = [...jobs].filter(([key]) => !existsSync(join(OUT_DIR, `${key}.mp3`)));
console.log(`${jobs.size} lines, ${missing.length} to record`);

if (missing.length > 0) {
  // Its phonemizer (espeak-ng built with Emscripten) installs global error handlers that
  // print a megabyte of minified source instead of the error; load it only when needed,
  // and report our own errors before it can (see fail below).
  const { KokoroTTS } = await import('kokoro-js');
  const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
  const wav = join(tmpdir(), `voice-${process.pid}.wav`);
  let done = 0;
  for (const [key, { voice, text }] of missing) {
    const audio = await tts.generate(text, { voice });
    await audio.save(wav);
    // Trim leading/trailing silence (so replies follow each other briskly), keep a short
    // tail so the last consonant isn't clipped, and encode small: mono, 48 kbps.
    const trim = 'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.08';
    const result = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-af', trim, '-ac', '1', '-b:a', '48k', join(OUT_DIR, `${key}.mp3`)]);
    if (result.status !== 0) fail(`ffmpeg failed on "${text}": ${result.stderr}`);
    done++;
    if (done % 25 === 0 || done === missing.length) console.log(`  ${done}/${missing.length}`);
  }
  rmSync(wav, { force: true });
}

// Drop recordings of lines that no longer exist, then write the list the site reads.
let removed = 0;
for (const file of readdirSync(OUT_DIR)) {
  if (file.endsWith('.mp3') && !jobs.has(file.slice(0, -4))) {
    rmSync(join(OUT_DIR, file));
    removed++;
  }
}
const keys = [...jobs.keys()].sort();
writeFileSync(LIST_FILE, `${JSON.stringify(keys, null, 1)}\n`);
console.log(`wrote ${keys.length} keys to src/data/voiceClips.json${removed ? `, removed ${removed} unused recordings` : ''}`);
