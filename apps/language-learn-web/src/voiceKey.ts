// Names a pre-generated audio clip. Both the browser (to find a clip) and tools/voice (to
// write it) call this, so the two always agree. The name changes whenever the voice, the
// text or VOICE_VERSION changes, which keeps CDN caches from serving an old recording.

// Bump to re-record everything (e.g. after changing generation settings).
const VOICE_VERSION = 1;

/** The text as spoken: single words are case-insensitive ("Good" in a subtitle = "good"). */
export function normalizeSpoken(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  return /\s/.test(trimmed) ? trimmed : trimmed.toLowerCase();
}

export function voiceKey(voice: string, text: string): string {
  return cyrb53(`${VOICE_VERSION}|${voice}|${normalizeSpoken(text)}`).toString(36);
}

// A small, fast 53-bit string hash (public domain, by bryc). Collisions are not a concern
// for a few hundred clips; it only has to be stable and identical in Node and browsers.
function cyrb53(input: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 2654435761);
    h2 = Math.imul(h2 ^ code, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}
