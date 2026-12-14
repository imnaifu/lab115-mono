/**
 * Note parsing utilities
 * Pure helpers that turn intercepted Xiaohongshu API items into PostData.
 */

import { type PostData } from "./csv";
import { formatDate, normalizePublishTime } from "./datetime";

/**
 * Renders an interact_info counter as text, leaving it empty when the API
 * didn't return it. Only the search endpoint returns the full interact_info;
 * the homepage feed (/ and /explore) and user_posted only carry liked_count.
 * An absent counter must stay blank so a reader can tell "not provided" apart
 * from a genuine zero — the previous `?? 0` fallback made every /explore row
 * look like it had 0 collects/comments/shares.
 */
function toCountText(value: any): string {
  if (value === undefined || value === null) return "";
  return normalizeCount(String(value));
}

// Multipliers for the abbreviated display units XHS uses: 万/亿 on
// xiaohongshu.com, K/M on rednote.com.
const COUNT_UNITS: Record<string, number> = {
  万: 1e4,
  亿: 1e8,
  k: 1e3,
  m: 1e6,
};

/**
 * The API returns counters as display strings, not integers: "1,937" below
 * 10k, and "1.6万" / "48.6K" (sometimes with a trailing "+") above it. Turn
 * them into plain digits so the CSV column is numeric and sortable. Values at
 * or above 10k are therefore approximate — the API never sends the exact
 * figure. Anything we don't recognise is kept as-is rather than dropped.
 */
function normalizeCount(text: string): string {
  const compact = text.replace(/[,\s+]/g, "");
  const match = compact.match(/^(\d+(?:\.\d+)?)(万|亿|k|m)?$/i);
  if (!match) return text.trim();
  const unit = match[2] ? COUNT_UNITS[match[2].toLowerCase()] : 1;
  return String(Math.round(Number(match[1]) * unit));
}

// Earliest plausible note: Xiaohongshu launched in 2013.
const EARLIEST_NOTE_S = Date.UTC(2013, 0, 1) / 1000;
const DAY_S = 24 * 60 * 60;

/**
 * The publish date hidden in a note id. Ids are 24 hex digits laid out like a
 * MongoDB ObjectId, whose first 8 digits are the creation time in Unix seconds;
 * the note detail's `time` field matches it to the second. Home feed, profile
 * and featured-video cards carry no date at all, so this fills their Publish
 * Time column without fetching each note. Anything that doesn't decode to a
 * sane date gives "" (left blank, like any value the API didn't send).
 */
export function publishTimeFromId(noteId: string): string {
  if (!/^[0-9a-f]{24}$/i.test(noteId)) return "";
  const seconds = parseInt(noteId.slice(0, 8), 16);
  if (seconds < EARLIEST_NOTE_S || seconds > Date.now() / 1000 + DAY_S) return "";
  return formatDate(new Date(seconds * 1000));
}

/** A note card's image links (only search cards and note details have them). */
function listImageUrls(note: any): string[] {
  if (!Array.isArray(note?.image_list)) return [];
  return note.image_list
    .map((img: any) => {
      if (Array.isArray(img.info_list) && img.info_list.length > 0) {
        return img.info_list[0]?.url ?? "";
      }
      return img.url_default ?? "";
    })
    .filter(Boolean);
}

/**
 * Converts a single intercepted note item into a PostData object.
 * Returns null when the item has no note_card payload.
 *
 * `baseOrigin` is the origin of the page the user is browsing (e.g.
 * https://www.xiaohongshu.com or https://www.rednote.com) so the generated
 * author link points at the same site the data came from.
 */
export function parseNoteToPostData(
  raw: any,
  baseOrigin: string
): PostData | null {
  // Search items wrap the note under note_card; non-note items (e.g. hot_query
  // recommend cards) have no note_card and are dropped.
  if (!raw?.note_card) return null;
  const note = raw.note_card;

  const title = note.display_title ?? "";
  // Album (board/note) entries spell it nick_name; the other lists say nickname.
  const authorName = note.user?.nickname || note.user?.nick_name || "";
  const userId = note.user?.user_id ?? "";

  const authorUrl = userId ? `${baseOrigin}/user/profile/${userId}` : "";

  const coverUrl = note.cover?.url_default ?? "";

  const imageUrls = listImageUrls(note);

  const noteId = raw.id ?? note.note_id ?? "";

  // Prefer the corner tag explicitly marked as publish_time; some items put a
  // location tag at index 0, so picking by type is more reliable than [0].
  // Cards without one (home feed, profile, featured videos) take the date
  // from the note id instead.
  const publishTimeTag = Array.isArray(note.corner_tag_info)
    ? note.corner_tag_info.find((tag: any) => tag?.type === "publish_time")
    : null;
  const publishTime =
    normalizePublishTime(publishTimeTag?.text ?? "") || publishTimeFromId(noteId);

  const likeCount = toCountText(note.interact_info?.liked_count);
  const collectCount = toCountText(note.interact_info?.collected_count);
  const commentCount = toCountText(note.interact_info?.comment_count);
  // List APIs name it shared_count; the note-detail feed API calls it
  // share_count, so accept either rather than silently emitting an empty cell.
  const sharedCount = toCountText(
    note.interact_info?.shared_count ?? note.interact_info?.share_count
  );

  // Build a link to the note's detail page from its id. The xsec_token (when
  // present on the item) is required for the link to open without a login
  // wall, so include it as a query param when available.
  const xsecToken = raw.xsec_token ?? note.user?.xsec_token ?? "";
  const noteUrl = noteId
    ? `${baseOrigin}/explore/${noteId}${
        xsecToken
          ? `?xsec_token=${encodeURIComponent(xsecToken)}&xsec_source=pc_search`
          : ""
      }`
    : "";

  return {
    title,
    authorName,
    publishTime,
    likeCount,
    collectCount,
    commentCount,
    sharedCount,
    coverUrl,
    authorUrl,
    imageUrls,
    noteUrl,
    noteId,
  };
}

/**
 * Converts a list of intercepted note items into PostData objects,
 * skipping any item that can't be parsed.
 */
export function parseInterceptedDataLocal(
  items: any,
  baseOrigin: string
): PostData[] {
  const posts: PostData[] = [];
  if (Array.isArray(items)) {
    for (const item of items) {
      const parsed = parseNoteToPostData(item, baseOrigin);
      if (parsed) posts.push(parsed);
    }
  }
  return posts;
}

/**
 * Completes a list row from the note's detail (the feed API's note_card, or
 * the page's own copy) when the user has opened that note. Home feed and
 * profile cards carry only the cover, title, author and like count; the
 * detail has every image, the publish time and all four counts. Only empty
 * fields are filled. A row still without image links gets its cover as the
 * one link, and `coverOnly` set so the panel can say why the rest is blank.
 */
export function completeRow(row: PostData, detailCard: any): PostData {
  const filled: PostData = { ...row };
  if (detailCard) {
    if (!filled.imageUrls.length) filled.imageUrls = listImageUrls(detailCard);
    const publishedMs = Number(detailCard.time ?? detailCard.last_update_time ?? 0);
    if (!filled.publishTime && publishedMs) filled.publishTime = formatDate(new Date(publishedMs));
    const interact = detailCard.interact_info ?? {};
    if (!filled.likeCount) filled.likeCount = toCountText(interact.liked_count);
    if (!filled.collectCount) filled.collectCount = toCountText(interact.collected_count);
    if (!filled.commentCount) filled.commentCount = toCountText(interact.comment_count);
    // The feed API names it share_count; list APIs say shared_count.
    if (!filled.sharedCount) {
      filled.sharedCount = toCountText(interact.share_count ?? interact.shared_count);
    }
  }
  filled.coverOnly = !filled.imageUrls.length;
  if (filled.coverOnly && filled.coverUrl) filled.imageUrls = [filled.coverUrl];
  return filled;
}
