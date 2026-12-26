/**
 * Post-detail parsing utilities
 * Pure helpers that turn an intercepted note-detail (feed) item into a
 * PostDetail: the playable video stream plus its metadata, the image list, and
 * author/time info. Unlike the search/list API, the feed API
 * (/api/sns/web/v1/feed) carries the video stream URLs under
 * note_card.video.media.stream.
 */

export interface VideoInfo {
  // The directly playable/downloadable .mp4 URL — the original upload (built
  // from consumer.origin_video_key) when available, otherwise the best stream
  // variant's master_url (see rankVideoVariants).
  url: string;
  // Fallback URLs tried in order when the primary url fails to download:
  // remaining original-upload CDN mirrors first, then each stream variant's
  // URLs (master_url + backup_urls), best variant first.
  backupUrls: string[];
  // How many of [url, ...backupUrls] are original uploads (they come first),
  // so a download can tell which kind it ended up with.
  originalCount: number;
  // For each of [url, ...backupUrls], the stream variant it belongs to (its
  // stream_desc, e.g. "fhd_268"), or "" for an original-upload URL; so a
  // download can tell which variant it ended up with.
  streams: string[];
  duration: string; // "mm:ss"
  size: string; // human-readable, e.g. "38.2 MB"
  resolution: string; // "WIDTHxHEIGHT"
}

export interface ImageInfo {
  // The page's own rendition: at most 1080px wide and stamped with a faint
  // site watermark in the corner. Downloads only fall back to it.
  url: string;
  // The full-size image as a .jpg, mirrors of one file in the order to try;
  // empty when url isn't in the known form (see fullSizeImageUrls).
  fullUrls: string[];
  // Smaller preview rendition for the panel's thumbnails; falls back to url.
  thumbUrl: string;
  width: number;
  height: number;
  // Live Photo (实况图) motion clip: primary .mp4 URL first, then backups.
  // Empty for ordinary still images.
  liveUrls: string[];
}

// Everything the .txt export needs beyond what the post head shows.
// Counts stay as the API's display text ("1.2万"), the same figures the page
// itself shows.
export interface NoteText {
  desc: string; // body with topic markers cleaned up
  tags: string[];
  ipLocation: string;
  publishedAt: string; // YYYY-MM-DD HH:mm
  likes: string;
  collects: string;
  comments: string;
  shares: string;
}

export interface PostDetail {
  noteId: string;
  title: string;
  author: string;
  avatar: string;
  time: string; // YYYY-MM-DD
  noteUrl: string;
  video: VideoInfo | null;
  images: ImageInfo[];
  text: NoteText;
}

// Codecs are listed in preference order: h264 is the most universally
// playable/downloadable, so we take it first and only fall back to newer
// codecs when h264 is absent.
const STREAM_CODEC_PREFERENCE = ["h264", "h265", "av1", "h266"];

// CDN hosts serving the original (watermark-free) upload addressed by
// consumer.origin_video_key. They are mirrors of the same file; bd is the
// commonly working one, hw/al are alternates.
const NO_WATERMARK_CDN_HOSTS = [
  "https://sns-video-bd.xhscdn.com",
  "https://sns-video-hw.xhscdn.com",
  "https://sns-video-al.xhscdn.com",
];

// CDN hosts serving the uploaded image addressed by its key, without the
// page rendition's downscaling and watermark. Mirrors of the same file; qc is
// the one the site's own config names first. Not ci.xiaohongshu.com, which
// serves them too: on that domain the request could carry the user's login
// cookies, and a download has no use for them.
const FULL_IMAGE_CDN_HOSTS = [
  "https://sns-img-qc.xhscdn.com",
  "https://sns-img-bd.xhscdn.com",
];
// Uploads are a mix of JPEG, PNG and HEIC (which Windows can't open without an
// add-on) and the CDN labels them all octet-stream, so the right extension
// isn't known up front. Its converter gives every one as a .jpg at full size;
// the huge width only means "don't shrink". Quality 90 sits
// between the default, which compresses harder, and 100, whose files outgrow the
// upload itself (8, 14 and 38 MB for one 32-megapixel, 10 MB HEIC).
const FULL_IMAGE_WIDTH = 99999;
const FULL_IMAGE_QUALITY = 90;
// A page rendition's path: /<minute stamp>/<32-hex signature>/<key>!<style>.
// The key may hold slashes ("notes_pre_post/1040g…").
const IMAGE_PATH = /^\/\d+\/[0-9a-f]{32}\/([^!]+)!/;

/**
 * URLs for a page image as a .jpg at most `width` pixels wide, or [] if the
 * address has an unknown form.
 */
export function resizedImageUrls(url: string, width: number, quality = 85): string[] {
  try {
    const key = new URL(url, "https://sns-webpic-qc.xhscdn.com").pathname.match(IMAGE_PATH)?.[1];
    return key ? FULL_IMAGE_CDN_HOSTS.map((host) => `${host}/${key}?imageView2/2/w/${width}/format/jpg/q/${quality}`) : [];
  } catch {
    return [];
  }
}

/** The full-size .jpg URLs for a page image URL, or [] if its form is unknown. */
function fullSizeImageUrls(url: string): string[] {
  return resizedImageUrls(url, FULL_IMAGE_WIDTH, FULL_IMAGE_QUALITY);
}

/**
 * A link to a page image that keeps working. The page's own addresses are
 * signed and answer 403 once they expire, so links in an exported file died.
 * An address of an unknown form is returned as it is.
 */
export function lastingImageUrl(url: string): string {
  return fullSizeImageUrls(url)[0] ?? url;
}

/** Formats a byte count as a human-readable MB string, e.g. "38.2 MB". */
function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "";
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Formats a millisecond duration as "mm:ss". */
function formatDuration(ms: number): string {
  if (!ms || ms <= 0) return "";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Formats an epoch-ms timestamp as YYYY-MM-DD (local time). */
function formatDate(epochMs: number): string {
  if (!epochMs) return "";
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Formats an epoch-ms timestamp as YYYY-MM-DD HH:mm (local time). */
function formatDateTime(epochMs: number): string {
  const day = formatDate(epochMs);
  if (!day) return "";
  const date = new Date(epochMs);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day} ${hours}:${minutes}`;
}

/** First entry with a master_url in a variant list, or null. */
function firstVariantWithUrl(variants: any): any | null {
  if (!Array.isArray(variants)) return null;
  return variants.find((entry: any) => entry?.master_url) ?? null;
}

/** A stream object's codec keys in preference order. */
function orderedStreamKeys(stream: any): string[] {
  // Named codecs first, then any other key. Since Nov 2026 both note videos and
  // Live Photos key their variants with opaque names (EF4–EF7), which the SSR
  // camel→snake conversion turns into "_e_f4"; sorting keeps EF4 ahead of EF5.
  return [
    ...STREAM_CODEC_PREFERENCE,
    ...Object.keys(stream)
      .sort()
      .filter((key) => !STREAM_CODEC_PREFERENCE.includes(key)),
  ];
}

/**
 * Walks codecs in preference order and returns the first stream variant with
 * a master_url, or null. Used for Live Photo clips; note videos weigh every
 * variant instead (rankVideoVariants). Both use the same
 * { <codec>: [{ master_url, backup_urls, ... }] } stream shape.
 */
function pickStreamVariant(stream: any): any | null {
  if (!stream || typeof stream !== "object") return null;
  const candidates = orderedStreamKeys(stream)
    .map((key) => firstVariantWithUrl(stream[key]))
    .filter(Boolean);
  // Prefer a variant that carries audio; fall back to the first when none
  // reports audio, as Live Photo clips usually don't.
  return candidates.find(hasAudio) ?? candidates[0] ?? null;
}

// stream_desc of the web player's own renditions ("WEB_259", "WEB_720P_3117",
// "WEB_258_skip"). On the xiaohongshu.com note checked on 2026-12-18, WEB_259
// (720p) carried the site's moving watermark (logo + author name) while
// fhd_268 in the same list was a clean 1080p .mp4 with audio. Only one note
// was checked, so this only ranks a WEB_ stream last, it doesn't drop it: a
// watermarked video still beats no video.
const WEB_PLAYER_STREAM = /^web_/i;

/**
 * Every downloadable note-video stream variant, best first.
 * When any variant has an audio track, only those compete: the web player
 * also lists video-only fragments it pairs with a separate audio stream (EF5
 * "WEB_720P_3117": .m4s, no audio_codec), which would save a silent clip. When
 * none reports audio, the first variant is kept alone, as before.
 * Order: not a web-player stream (WEB_PLAYER_STREAM) first, then codec
 * preference (orderedStreamKeys), then the larger picture, then the higher
 * bitrate. The site lists variants in no useful order (WEB_259 at 720p comes
 * before fhd_268 at 1080p), so taking the first per codec, as up to 1.6.6,
 * saved the watermarked one.
 */
function rankVideoVariants(stream: any): any[] {
  if (!stream || typeof stream !== "object") return [];
  const all = orderedStreamKeys(stream).flatMap((key, keyRank) =>
    (Array.isArray(stream[key]) ? stream[key] : [])
      .filter((variant: any) => variant?.master_url)
      .map((variant: any) => ({ variant, keyRank })),
  );
  const withAudio = all.filter(({ variant }) => hasAudio(variant));
  const pool = withAudio.length ? withAudio : all.slice(0, 1);
  const isWebStream = (variant: any) =>
    WEB_PLAYER_STREAM.test(String(variant.stream_desc ?? ""));
  const pixels = (variant: any) =>
    (Number(variant.width) || 0) * (Number(variant.height) || 0);
  const bitrate = (variant: any) =>
    Number(variant.avg_bitrate ?? variant.video_bitrate) || 0;
  return pool
    .sort(
      (a, b) =>
        Number(isWebStream(a.variant)) - Number(isWebStream(b.variant)) ||
        a.keyRank - b.keyRank ||
        pixels(b.variant) - pixels(a.variant) ||
        bitrate(b.variant) - bitrate(a.variant),
    )
    .map(({ variant }) => variant);
}

/** Whether a stream variant reports an audio track. */
function hasAudio(variant: any): boolean {
  return Boolean(variant.audio_codec) || Number(variant.audio_channels) > 0;
}

/** A stream variant's master_url followed by its backup_urls. */
function variantUrls(variant: any): string[] {
  return [
    variant.master_url,
    ...(Array.isArray(variant.backup_urls)
      ? variant.backup_urls.filter(Boolean)
      : []),
  ];
}

/** The original upload and the ranked stream variants of a note's video, or null if none. */
function pickVideoInfo(note: any): VideoInfo | null {
  const variants = rankVideoVariants(note.video?.media?.stream);
  const variant = variants[0];
  if (!variant) return null;

  // The stream variants are re-encodes, and some of them (the web player's
  // WEB_ ones) carry the site's watermark, while consumer.origin_video_key
  // addresses the original upload on the sns-video CDNs. Prefer the original
  // and keep the stream URLs as fallbacks so downloads still succeed if the
  // key is missing (xiaohongshu.com served no `consumer` in Nov 2026, neither
  // in feed responses nor in the SSR state, and still didn't on 2026-12-18;
  // rednote.com did) or those CDNs reject the request.
  const originVideoKey = note.video?.consumer?.origin_video_key;
  const originalUrls = originVideoKey
    ? NO_WATERMARK_CDN_HOSTS.map((host) => `${host}/${originVideoKey}`)
    : [];
  const streamCandidates = variants.flatMap((entry) =>
    variantUrls(entry).map((url) => ({ url, stream: String(entry.stream_desc ?? "") })),
  );
  const [primaryUrl, ...fallbackUrls] = [
    ...originalUrls,
    ...streamCandidates.map((candidate) => candidate.url),
  ];

  return {
    url: primaryUrl,
    backupUrls: fallbackUrls,
    originalCount: originalUrls.length,
    streams: [
      ...originalUrls.map(() => ""),
      ...streamCandidates.map((candidate) => candidate.stream),
    ],
    duration: formatDuration(variant.duration ?? variant.video_duration ?? 0),
    // Size/resolution metadata only exists on the stream variant; the original
    // file's size differs from the stream encode's.
    size: formatSize(variant.size ?? 0),
    resolution:
      variant.width && variant.height
        ? `${variant.width}×${variant.height}`
        : "",
  };
}

/** Extracts the downloadable image URLs from a note's image_list. */
function pickImages(note: any): ImageInfo[] {
  if (!Array.isArray(note.image_list)) return [];
  return note.image_list
    .map((img: any): ImageInfo | null => {
      // Prefer url_default (what the page shows); fall back to the WB_DFT scene in
      // info_list, then any info_list entry.
      let url = img.url_default ?? "";
      if (!url && Array.isArray(img.info_list)) {
        const dft = img.info_list.find(
          (info: any) => info?.image_scene === "WB_DFT"
        );
        url = dft?.url ?? img.info_list[0]?.url ?? "";
      }
      if (!url) return null;
      // The panel shows images in ~88px cells, and loading url's 1080px
      // rendition for each made switching notes slow: use the preview one
      // (url_pre, or the WB_PRV scene) for display.
      const preview = Array.isArray(img.info_list)
        ? img.info_list.find((info: any) => info?.image_scene === "WB_PRV")?.url
        : "";
      const thumbUrl = img.url_pre || preview || url;
      // Live Photos carry their motion clip under img.stream in the same
      // per-codec shape as note videos (flagged live_photo: true). Ordinary
      // images have an empty stream, so a playable variant alone decides —
      // not the flag, in case it is missing or renamed.
      const liveVariant = pickStreamVariant(img.stream);
      return {
        url,
        fullUrls: fullSizeImageUrls(url),
        thumbUrl,
        width: img.width ?? 0,
        height: img.height ?? 0,
        liveUrls: liveVariant ? variantUrls(liveVariant) : [],
      };
    })
    .filter((img: ImageInfo | null): img is ImageInfo => img !== null);
}

/**
 * Turns the body's inline topic markers into plain hashtags: XHS writes a
 * topic as "#name[话题]#" (the bracket word varies by site language), which
 * reads as noise in a text file.
 */
function cleanDesc(desc: string): string {
  return desc.replace(/#([^#\n\[\]]+)\[[^\]\n]*\]#/g, "#$1").trim();
}

/** Builds the NoteText block from a feed note_card. */
function pickNoteText(note: any): NoteText {
  const interact = note.interact_info ?? {};
  const asText = (value: any) =>
    value === undefined || value === null ? "" : String(value);
  return {
    desc: cleanDesc(note.desc ?? ""),
    tags: Array.isArray(note.tag_list)
      ? note.tag_list.map((tag: any) => tag?.name).filter(Boolean)
      : [],
    ipLocation: note.ip_location ?? "",
    publishedAt: formatDateTime(note.time ?? note.last_update_time ?? 0),
    likes: asText(interact.liked_count),
    collects: asText(interact.collected_count),
    comments: asText(interact.comment_count),
    // The feed API names it share_count; list APIs say shared_count.
    shares: asText(interact.share_count ?? interact.shared_count),
  };
}

/**
 * Converts a single intercepted feed item into a PostDetail object.
 * Handles both video notes (with a playable stream) and image (图文) notes.
 * Returns null only when the item has nothing downloadable — neither a
 * resolvable video stream nor any images.
 */
export function parseNoteDetail(raw: any, baseOrigin: string): PostDetail | null {
  const note = raw?.note_card;
  if (!note) return null;

  // video is null for image-only (图文) posts — that's expected.
  const video = pickVideoInfo(note);
  const images = pickImages(note);
  // Nothing to download (no stream and no images) → skip.
  if (!video && images.length === 0) return null;

  const noteId = note.note_id ?? raw.id ?? "";
  // The feed response carries no note-scoped xsec_token (only the search/list
  // API does). We intentionally do NOT fall back to note.user.xsec_token —
  // that's the author-profile token and produces a broken /explore link
  // (error 300031). When no note token is available, emit the bare /explore
  // path; the popup overrides this with the live page URL (which has a working
  // token + xsec_source) for the note the user currently has open.
  const xsecToken = raw.xsec_token ?? "";
  const noteUrl = noteId
    ? `${baseOrigin}/explore/${noteId}${
        xsecToken
          ? `?xsec_token=${encodeURIComponent(xsecToken)}&xsec_source=pc_feed`
          : ""
      }`
    : "";

  return {
    noteId,
    title: note.title ?? "",
    author: note.user?.nickname ?? "",
    avatar: note.user?.avatar ?? "",
    time: formatDate(note.time ?? note.last_update_time ?? 0),
    noteUrl,
    video,
    images,
    text: pickNoteText(note),
  };
}

// Field labels for the .txt file, supplied by the popup in the UI language. Each
// includes its own separator ("Author: ", "作者：") since CJK uses a
// full-width colon.
export interface NoteTextLabels {
  author: string;
  published: string;
  ip: string;
  counts: string; // e.g. "Likes / Collects / Comments / Shares"
  tags: string;
  link: string;
}

/**
 * Renders a post as the plain-text .txt file saved next to its media: a
 * "label: value" header (empty fields skipped), then the body.
 */
export function formatNoteText(post: PostDetail, labels: NoteTextLabels): string {
  const { text } = post;
  const counts = [text.likes, text.collects, text.comments, text.shares];
  const header: Array<[string, string]> = [
    [labels.author, post.author],
    [labels.published, text.publishedAt || post.time],
    [labels.ip, text.ipLocation],
    [labels.counts, counts.some(Boolean) ? counts.map((c) => c || "-").join(" / ") : ""],
    [labels.tags, text.tags.map((tag) => `#${tag}`).join(" ")],
    [labels.link, post.noteUrl],
  ];
  const lines = [
    post.title,
    "",
    ...header.filter(([, value]) => value).map(([label, value]) => `${label}${value}`),
  ];
  if (text.desc) lines.push("", text.desc);
  return lines.join("\n").trim() + "\n";
}
