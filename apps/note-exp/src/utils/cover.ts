/**
 * Fetches note covers as small JPEGs for the Excel export. The image CDN allows
 * any origin, so this needs no host permission.
 */

import { type CoverImage } from "./xlsx";
import { resizedImageUrls } from "./video";

const COVERS_AT_ONCE = 6;
const COVER_TIMEOUT_MS = 15_000;
// About four times the cell's width, so a cover can be enlarged in the sheet.
const COVER_WIDTH = 360;

async function fetchCover(coverUrl: string): Promise<CoverImage | null> {
  if (!coverUrl) return null;
  // Last resort: the page's own rendition, over https (the API says http).
  const candidates = [
    ...resizedImageUrls(coverUrl, COVER_WIDTH),
    coverUrl.replace(/^http:/, "https:"),
  ];
  for (const url of candidates) {
    try {
      const response = await fetch(url, {
        credentials: "omit",
        signal: AbortSignal.timeout(COVER_TIMEOUT_MS),
      });
      if (!response.ok) continue;
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob); // throws if it isn't an image
      const { width, height } = bitmap;
      let bytes = new Uint8Array(await blob.arrayBuffer());
      // The page's rendition is WebP, which Excel can't show.
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
        const canvas = new OffscreenCanvas(width, height);
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
        const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
        bytes = new Uint8Array(await jpeg.arrayBuffer());
      }
      bitmap.close();
      return { bytes, width, height };
    } catch {
      // unreachable, too slow or not an image: try the next address
    }
  }
  return null;
}

/** Covers in the order of `urls`, null where none could be fetched. */
export async function fetchCovers(
  urls: string[],
  onProgress: (done: number) => void,
): Promise<(CoverImage | null)[]> {
  const covers: (CoverImage | null)[] = new Array(urls.length).fill(null);
  let next = 0;
  let done = 0;
  await Promise.all(
    Array.from({ length: COVERS_AT_ONCE }, async () => {
      while (next < urls.length) {
        const index = next++;
        covers[index] = await fetchCover(urls[index]);
        done += 1;
        onProgress(done);
      }
    }),
  );
  return covers;
}
