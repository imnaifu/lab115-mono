/**
 * Injected Script
 *
 * This script is injected into the page's JavaScript context (not content script context).
 * It runs in the same context as the page's own scripts, so it can properly intercept
 * fetch and XHR requests before the page code can save references to them.
 *
 * Communication with content script is done via window.postMessage.
 */

(function () {
  "use strict";

  // Check if already injected
  if ((window as any).__XHS_EXPORTER_INJECTED__) {
    return;
  }
  (window as any).__XHS_EXPORTER_INJECTED__ = true;

  // Note items accumulated from EVERY list source: search results, the
  // homepage feed (API + SSR first screen) and user-profile note lists (API +
  // SSR first screen). The cache is never reset automatically — navigating
  // between pages or searches keeps accumulating; only the popup's Clear
  // button empties it.
  let cachedListItems: any[] = [];
  // Track note ids we've already cached. List APIs are paginated and different
  // sources can return the same note, so we dedupe by `item.id` to avoid
  // duplicate rows in the exported CSV.
  const seenNoteIds = new Set<string>();
  // Total items received across all responses BEFORE dedup, so the popup can
  // show how many duplicates were skipped.
  let totalReceived = 0;
  // Set when the user clears via the popup. Stops the SSR homefeed seeding
  // below from instantly re-adding the homepage first screen after a clear
  // (those notes are still in __INITIAL_STATE__, but the user asked for them
  // to be gone; a page reload starts seeding again).
  let listCleared = false;
  // Profile notes that were on screen when the user cleared, so the profile
  // seeding below doesn't put them straight back from the still-populated
  // store. Per id rather than a flag like listCleared: after a Clear, opening
  // another profile in the same tab (no reload) must still pick up that
  // profile's first screen.
  const clearedProfileNoteIds = new Set<string>();
  // The same for the notes of a collection album (专辑, /board/<id>) page, see
  // captureBoardStore.
  const clearedBoardNoteIds = new Set<string>();

  // Raw single-post items captured from the note-detail (feed) endpoint —
  // both image (图文) and video notes. We store raw items (mirroring
  // cachedListItems) and let the popup parse them with utils/video,
  // keeping this injected script dependency-free.
  // One entry per note id, the note the user is viewing last (the panel shows
  // the last one).
  let cachedPostItems: any[] = [];

  /**
   * Stores a post, replacing any earlier copy of the same note and moving it
   * to the end. The first copy is not always the whole note: a note opened
   * from the feed shows up in __INITIAL_STATE__ with just the card's cover and
   * title until the feed request returns, and the side panel (polling every
   * second) often catches it in that gap. Keeping the first copy, as up to
   * 1.5.1, left such posts at one image and no body.
   */
  function upsertPost(item: any) {
    const id = item?.id;
    if (!id) return;
    cachedPostItems = [
      ...cachedPostItems.filter((post) => post.id !== id),
      item,
    ];
  }

  /** How much of a note a snake_case note_card holds. */
  function postSize(card: any) {
    return {
      images: Array.isArray(card?.image_list) ? card.image_list.length : 0,
      desc: typeof card?.desc === "string" ? card.desc.length : 0,
      video: !!card?.video,
    };
  }

  /** Whether `next` holds more of the note than `prev` (see postSize). */
  function isFuller(next: ReturnType<typeof postSize>, prev: ReturnType<typeof postSize>) {
    return (
      next.images > prev.images ||
      next.desc > prev.desc ||
      (next.video && !prev.video)
    );
  }

  // Note-list API endpoints we intercept (GET or POST):
  // - search:   so.xiaohongshu.com/api/sns/web/v2/search/notes
  //             edith.xiaohongshu.com/api/sns/web/v1/search/notes (legacy)
  // - homepage: /api/sns/web/v1/homefeed (scroll-loaded recommend feed)
  // - profile:  /api/sns/web/v1/user_posted (a user's posted notes)
  // - collects: /api/sns/web/v2/note/collect/page (a profile's 收藏 tab;
  //             same data.notes shape as user_posted)
  // - albums:   /api/sns/web/v1/board/note (a collection album, /board/<id>;
  //             data.notes again, 30 per page, with the full interact_info)
  // - featured videos: /api/sns/web/v1/common/dual_feed (the 精选视频 page,
  //             /red_video; flat cards under data.data, see dualFeedToListItem)
  // Host differs per endpoint/version but all are under xiaohongshu.com /
  // rednote.com, which the domain check below already covers.
  const DUAL_FEED_PATH = "/api/sns/web/v1/common/dual_feed";
  const NOTE_LIST_PATHS = [
    "/api/sns/web/v2/search/notes",
    "/api/sns/web/v1/search/notes",
    "/api/sns/web/v1/homefeed",
    "/api/sns/web/v1/user_posted",
    "/api/sns/web/v2/note/collect/page",
    "/api/sns/web/v1/board/note",
    DUAL_FEED_PATH,
  ];

  // Note-detail (feed) endpoint. Unlike the search/list endpoints above, the
  // feed response carries the playable video stream URLs under
  // note_card.video.media.stream, so we hook it separately to capture videos.
  const NOTE_FEED_PATHS = ["/api/sns/web/v1/feed"];

  /**
   * Normalizes a possibly protocol-relative or relative URL to an absolute one,
   * so the path/domain checks below see a consistent form.
   */
  function normalizeUrl(url: string): string {
    if (url.startsWith("//")) return `https:${url}`;
    if (!url.includes("://")) {
      return new URL(url, window.location.origin).toString();
    }
    return url;
  }

  /**
   * Whether a URL is on the Xiaohongshu/RedNote domains we care about.
   * rednote.com (the overseas brand) may serve the API from its own host
   * (edith.rednote.com) or still proxy to xiaohongshu.com, so we accept either
   * domain rather than hardcoding one.
   */
  function isKnownDomain(normalized: string): boolean {
    return (
      normalized.includes("xiaohongshu.com") ||
      normalized.includes("rednote.com")
    );
  }

  /**
   * Checks if a URL is one of the Xiaohongshu note-list API endpoints.
   */
  function isNoteListAPI(url: string): boolean {
    if (!url) return false;
    const normalized = normalizeUrl(url);
    return (
      isKnownDomain(normalized) &&
      NOTE_LIST_PATHS.some((path) => normalized.includes(path))
    );
  }

  /**
   * Checks if a URL is the Xiaohongshu note-detail (feed) API endpoint.
   */
  function isNoteFeedAPI(url: string): boolean {
    if (!url) return false;
    const normalized = normalizeUrl(url);
    return (
      isKnownDomain(normalized) &&
      NOTE_FEED_PATHS.some((path) => normalized.includes(path))
    );
  }

  /**
   * Send message to content script
   */
  function sendToContentScript(message: any) {
    window.postMessage(
      {
        source: "xhs-exporter-injected",
        ...message,
      },
      "*"
    );
  }

  // Steps already reported from this page, so a poll that breaks the same way
  // twice a second says so once.
  const reportedErrors = new Set<string>();

  /**
   * Reports an error our own code caught to the error log (logError in
   * background.ts). There is no window-wide listener here on purpose: the
   * site's scripts run in this same window, and their errors aren't ours.
   */
  function reportError(step: string, error: unknown) {
    const { name, stack } = (error ?? {}) as { name?: string; stack?: string };
    const key = `${step}|${name}`;
    if (reportedErrors.has(key)) return;
    reportedErrors.add(key);
    sendToContentScript({
      type: "ERROR",
      step,
      name: String(name),
      // Long enough for the first frames; only positions in our files are kept.
      stack: String(stack ?? "").slice(0, 2000),
    });
  }

  /**
   * Recursively converts an object's keys from camelCase to snake_case (arrays
   * are mapped, primitives pass through). Xiaohongshu's SSR state
   * (__INITIAL_STATE__) uses camelCase while its API responses use snake_case;
   * converting makes an SSR note match the feed-API shape the popup parser
   * (utils/video) already understands, so one parser handles both sources.
   */
  function camelToSnakeDeep(value: any): any {
    if (Array.isArray(value)) return value.map(camelToSnakeDeep);
    if (value && typeof value === "object") {
      const out: Record<string, any> = {};
      for (const key of Object.keys(value)) {
        const snakeKey = key.replace(/([A-Z])/g, "_$1").toLowerCase();
        out[snakeKey] = camelToSnakeDeep(value[key]);
      }
      return out;
    }
    return value;
  }

  /**
   * Seeds cachedPostItems from window.__INITIAL_STATE__ when the note the user
   * is currently viewing isn't captured yet, or the page now holds more of it
   * than the copy we have (see upsertPost). Detail pages opened directly
   * (or reached via SPA navigation from search) are server-rendered: the note
   * lives in note.noteDetailMap and NO feed API request fires, so the network
   * hooks never see it. Values are wrapped in Vue refs ({ __v_isRef, _value }),
   * which a JSON replacer strips; the plain camelCase note is then converted to
   * the snake_case feed-item shape ({ id, xsec_token, note_card }) so it flows
   * through the same pipeline as intercepted feed items.
   */
  function captureInitialStateNote() {
    try {
      const state = (window as any).__INITIAL_STATE__;
      const noteStore = state?.note;
      if (!noteStore) return;
      // Top-level store values are Vue refs; unwrap to the underlying value.
      const unref = (val: any) =>
        val && typeof val === "object" && val.__v_isRef ? val._value : val;

      const detailMap = unref(noteStore.noteDetailMap);
      if (!detailMap) return;
      const currentId =
        unref(noteStore.currentNoteId) ||
        unref(noteStore.firstNoteId) ||
        Object.keys(detailMap)[0];
      if (!currentId) return;

      const entry = unref(detailMap[currentId]);
      const rawNote = entry && unref(entry.note);
      if (!rawNote) return;

      // Cheap guard (the panel polls twice a second): skip the heavy
      // serialization below unless the page holds more of this note than the
      // cached copy, e.g. the full note has replaced the feed card's preview.
      const cached = cachedPostItems.find((post) => post.id === currentId);
      if (cached) {
        const images = unref(rawNote.imageList);
        const desc = unref(rawNote.desc);
        const live = {
          images: Array.isArray(images) ? images.length : 0,
          desc: typeof desc === "string" ? desc.length : 0,
          video: !!unref(rawNote.video),
        };
        if (!isFuller(live, postSize(cached.note_card))) return;
      }

      // Strip Vue refs/reactivity to a plain camelCase object, then convert to
      // the snake_case shape parseNoteDetail expects.
      const plainNote = JSON.parse(
        JSON.stringify(rawNote, (_key, val) =>
          val && typeof val === "object" && val.__v_isRef ? val._value : val
        )
      );
      const noteCard = camelToSnakeDeep(plainNote);
      const id = noteCard.note_id ?? currentId;
      // note-level xsec_token is the working, note-scoped token for the link.
      upsertPost({ id, xsec_token: noteCard.xsec_token ?? "", note_card: noteCard });
    } catch (error) {
      // __INITIAL_STATE__ shape changed or unreadable: the page goes on as if
      // it held nothing, and the error log tells us.
      reportError("store_note", error);
    }
  }

  /**
   * Wraps a raw list-API entry into the { id, xsec_token, note_card } shape the
   * popup parser expects, or returns null for non-note entries (e.g. the
   * model_type "hot_query" recommend chips search responses interleave).
   * Search/homefeed items already carry note_card; user_posted returns bare
   * notes with note_id and the card fields at the top level, so those get
   * wrapped instead.
   */
  function toListItem(item: any): any | null {
    if (item?.note_card) return item;
    if (item?.note_id) {
      return {
        id: item.note_id,
        xsec_token: item.xsec_token ?? "",
        note_card: item,
      };
    }
    return null;
  }

  /**
   * Rebuilds a 精选视频 card from common/dual_feed into the list-item shape
   * the popup parser reads. These cards are flat (title, liked_count, user
   * {nickname, userid, images}, images_list holding just the cover, and
   * xsec_token on the item itself, no note_card) and carry nothing more: no
   * publish time (the parser takes it from the note id), no collect /
   * comment / share counts.
   */
  function dualFeedToListItem(item: any): any | null {
    if (!item?.id) return null;
    const cover = Array.isArray(item.images_list) ? item.images_list[0] : null;
    return {
      id: item.id,
      xsec_token: item.xsec_token ?? "",
      note_card: {
        note_id: item.id,
        type: item.type,
        // An untitled video still gets its text, so rows can be told apart.
        display_title: item.title || item.desc || "",
        user: {
          nickname: item.user?.nickname ?? "",
          user_id: item.user?.userid ?? "",
          avatar: item.user?.images ?? "",
        },
        interact_info: { liked_count: item.liked_count },
        cover: cover ? { url_default: cover.url ?? "", url_pre: cover.pre_url ?? "" } : undefined,
      },
    };
  }

  /**
   * Appends normalized list items to the cache, deduping by id, and updates
   * the before-dedup counter the popup shows as "received".
   */
  function appendListItems(items: any[]) {
    totalReceived += items.length;
    const uniqueNewItems = items.filter((item) => {
      const id = item?.id;
      if (!id || seenNoteIds.has(id)) return false;
      seenNoteIds.add(id);
      return true;
    });
    cachedListItems = [...cachedListItems, ...uniqueNewItems];
  }

  /**
   * Seeds cachedListItems from window.__INITIAL_STATE__'s homepage feed store.
   * The homepage first screen is server-rendered: those notes never hit the
   * homefeed API, so the network hooks can't see them. Only runs on the actual
   * homepage ("/" or "/explore" — note detail pages are "/explore/<id>"), and
   * stops after the user clears so cleared notes don't instantly reappear from
   * the still-populated SSR store (a page reload starts seeding again).
   */
  function captureInitialStateHomeFeed() {
    if (listCleared) return;
    const path = window.location.pathname;
    if (path !== "/" && path !== "/explore") return;
    try {
      const state = (window as any).__INITIAL_STATE__;
      const feedStore = state?.feed;
      if (!feedStore) return;
      // Top-level store values are Vue refs; unwrap to the underlying value.
      const unref = (val: any) =>
        val && typeof val === "object" && val.__v_isRef ? val._value : val;

      const feeds = unref(feedStore.feeds);
      if (!Array.isArray(feeds)) return;

      const freshItems: any[] = [];
      for (const rawItem of feeds) {
        const id = unref(rawItem?.id);
        // Cheap guard: skip the heavy serialization below for already-cached
        // notes (the 1s popup poll calls this repeatedly).
        if (!id || seenNoteIds.has(id)) continue;
        // Strip Vue refs/reactivity to a plain camelCase object, then convert
        // to the snake_case list-item shape the popup parser expects.
        const plainItem = JSON.parse(
          JSON.stringify(rawItem, (_key, val) =>
            val && typeof val === "object" && val.__v_isRef ? val._value : val
          )
        );
        if (plainItem?.modelType !== "note" || !plainItem.noteCard) continue;
        freshItems.push({
          id,
          xsec_token: plainItem.xsecToken ?? "",
          note_card: camelToSnakeDeep(plainItem.noteCard),
        });
      }
      if (freshItems.length) appendListItems(freshItems);
    } catch (error) {
      // __INITIAL_STATE__ shape changed or unreadable: the page goes on as if
      // it held nothing, and the error log tells us.
      reportError("store_home", error);
    }
  }

  /**
   * The notes of a profile's own Notes tab as the page holds them in
   * window.__INITIAL_STATE__ (user.notes[0]); empty off /user/profile/ pages.
   * The other user.notes slots are the profile's other tabs, which load
   * through requests: collections via the hooked collect endpoint, and likes
   * aren't exported.
   */
  function profileStoreNotes(): any[] {
    if (!window.location.pathname.startsWith("/user/profile/")) return [];
    const unref = (val: any) =>
      val && typeof val === "object" && val.__v_isRef ? val._value : val;
    const groups = unref((window as any).__INITIAL_STATE__?.user?.notes);
    const ownNotes = Array.isArray(groups) ? unref(groups[0]) : null;
    return Array.isArray(ownNotes) ? ownNotes : [];
  }

  function profileNoteId(rawItem: any): string {
    const unref = (val: any) =>
      val && typeof val === "object" && val.__v_isRef ? val._value : val;
    return unref(rawItem?.id) || unref(rawItem?.noteCard)?.noteId || "";
  }

  /**
   * Seeds cachedListItems from a profile's server-rendered notes. A profile's
   * first screen (up to 30 notes) comes with the page and never goes through
   * user_posted, so a profile with a single screen of notes captured nothing
   * and a longer one lost its newest notes. Logged-out pages render these
   * notes with empty ids; they are skipped (no link to build, and they would
   * all dedupe into one row).
   */
  function captureInitialStateProfile() {
    try {
      const freshItems: any[] = [];
      for (const rawItem of profileStoreNotes()) {
        const id = profileNoteId(rawItem);
        if (!id || seenNoteIds.has(id) || clearedProfileNoteIds.has(id)) continue;
        const plainItem = JSON.parse(
          JSON.stringify(rawItem, (_key, val) =>
            val && typeof val === "object" && val.__v_isRef ? val._value : val
          )
        );
        if (!plainItem?.noteCard) continue;
        freshItems.push({
          id,
          xsec_token: plainItem.xsecToken ?? plainItem.noteCard.xsecToken ?? "",
          note_card: camelToSnakeDeep(plainItem.noteCard),
        });
      }
      if (freshItems.length) appendListItems(freshItems);
    } catch (error) {
      // __INITIAL_STATE__ shape changed or unreadable: the page goes on as if
      // it held nothing, and the error log tells us.
      reportError("store_profile", error);
    }
  }

  /**
   * The notes the page's board store holds for the album in the URL
   * (/board/<id>, also /board/<id>/<noteId> with a note open over it); empty
   * on any other page. The store keeps every page board/note returned, keyed
   * by album id, as { cursor, hasMore, notes } with camelCase notes.
   */
  function boardStoreNotes(): any[] {
    const match = window.location.pathname.match(/^\/board\/([^/]+)/);
    if (!match) return [];
    const unref = (val: any) =>
      val && typeof val === "object" && val.__v_isRef ? val._value : val;
    const feedsMap = unref((window as any).__INITIAL_STATE__?.board?.boardFeedsMap);
    const notes = unref(unref(feedsMap?.[match[1]])?.notes);
    return Array.isArray(notes) ? notes : [];
  }

  function boardNoteId(rawNote: any): string {
    const unref = (val: any) =>
      val && typeof val === "object" && val.__v_isRef ? val._value : val;
    const id = unref(rawNote?.noteId);
    return typeof id === "string" ? id : "";
  }

  /**
   * Seeds cachedListItems from the album's notes in the page's store. The
   * board/note hook alone misses notes that loaded before the hook was in
   * place (the extension installed or updated with the album already open)
   * and, if the album's first screen is server-rendered the way a profile's
   * is, that first screen on a directly opened album link (not checked on a
   * real page yet).
   */
  function captureBoardStore() {
    try {
      const freshItems: any[] = [];
      for (const rawNote of boardStoreNotes()) {
        // Cheap guard: the panel polls this every 500 ms, so skip the heavy
        // serialization below for notes already captured or cleared.
        const id = boardNoteId(rawNote);
        if (!id || seenNoteIds.has(id) || clearedBoardNoteIds.has(id)) continue;
        const plainNote = JSON.parse(
          JSON.stringify(rawNote, (_key, val) =>
            val && typeof val === "object" && val.__v_isRef ? val._value : val
          )
        );
        // Back to the API's snake_case so toListItem / the popup parser read
        // it like an intercepted board/note entry.
        const item = toListItem(camelToSnakeDeep(plainNote));
        if (item) freshItems.push(item);
      }
      if (freshItems.length) appendListItems(freshItems);
    } catch (error) {
      // __INITIAL_STATE__ shape changed or unreadable: the page goes on as if
      // it held nothing, and the error log tells us.
      reportError("store_board", error);
    }
  }

  function hookXHR() {
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function (
      method: string,
      url: string | URL,
      async?: boolean,
      username?: string | null,
      password?: string | null
    ) {
      (this as any)._url = typeof url === "string" ? url : url.toString();
      return originalOpen.call(
        this,
        method,
        url,
        async ?? true,
        username ?? null,
        password ?? null
      );
    };

    XMLHttpRequest.prototype.send = function (
      body?: Document | XMLHttpRequestBodyInit | null
    ) {
      const url = (this as any)._url;
      const isList = isNoteListAPI(url);
      const isFeed = isNoteFeedAPI(url);
      if (!url || (!isList && !isFeed)) {
        return originalSend.call(this, body);
      }

      const handleResponse = () => {
        if (this.status !== 200) return;
        const data = JSON.parse(this.responseText);
        const allItems = data?.data?.items || [];

        if (isList) {
          // user_posted and collect responses put the notes under data.notes; the other
          // list endpoints use data.items. Normalize entries and keep only
          // real note items so non-note cards don't pollute the received /
          // unique / duplicate counts.
          // dual_feed (精选视频) is the odd one out: flat cards under data.data.
          const isDualFeed = url.includes(DUAL_FEED_PATH);
          const listEntries = isDualFeed
            ? data?.data?.data ?? []
            : data?.data?.items ?? data?.data?.notes ?? [];
          const noteItems = listEntries
            .map(isDualFeed ? dualFeedToListItem : toListItem)
            .filter(Boolean);
          appendListItems(noteItems);
          sendToContentScript({
            type: "DATA_CACHED",
            data: cachedListItems,
            url,
            count: cachedListItems.length,
            totalReceived,
          });
        }

        if (isFeed) {
          // The feed endpoint returns the full note (image_list for 图文 posts,
          // and video.media.stream URLs for video posts). Keep every note that
          // has a note_card — the popup decides what's downloadable. It always
          // replaces an earlier copy of the same note: that one may be the feed
          // card's preview from __INITIAL_STATE__ (see upsertPost).
          allItems
            .filter((item: any) => item?.note_card)
            .forEach(upsertPost);
          sendToContentScript({
            type: "POST_CACHED",
            data: cachedPostItems,
            url,
            count: cachedPostItems.length,
          });
        }
      };

      this.addEventListener("loadend", () => {
        try {
          handleResponse();
        } catch (error) {
          // Not JSON, or a shape we don't know. Caught so it doesn't surface
          // among the site's own errors.
          reportError(isFeed ? "response_note" : "response_list", error);
        }
      });
      return originalSend.call(this, body);
    };
  }

  /**
   * Initialize hooks
   */
  function initHooks() {
    hookXHR();
  }

  /**
   * Listen for messages from content script
   */
  window.addEventListener("message", (event) => {
    // Only accept messages from our content script
    if (event.data?.source !== "xhs-exporter-content") {
      return;
    }

    const { action } = event.data;

    switch (action) {
      case "getData":
        // The homepage first screen is server-rendered and fires no list API
        // request; pull it from __INITIAL_STATE__ so the list tab still gets it.
        captureInitialStateHomeFeed();
        // Same for a profile's first screen of notes.
        captureInitialStateProfile();
        // And an album's notes the board/note hook may have missed.
        captureBoardStore();
        sendToContentScript({
          type: "DATA_RESPONSE",
          data: cachedListItems,
          // count is the true unique (deduped) item count; totalReceived is the
          // raw count before dedup, so the popup can show duplicates skipped.
          count: cachedListItems.length,
          totalReceived,
        });
        break;
      case "getPosts":
        // Server-rendered detail pages make no feed request; pull the currently
        // open note from __INITIAL_STATE__ so the post tab still gets it.
        captureInitialStateNote();
        sendToContentScript({
          type: "POST_RESPONSE",
          data: cachedPostItems,
          count: cachedPostItems.length,
        });
        break;
      case "clearData":
        // Reset all accumulated state so capturing starts clean
        cachedListItems = [];
        seenNoteIds.clear();
        totalReceived = 0;
        // Stop SSR homefeed seeding from re-adding the homepage first screen
        // the user just cleared (see captureInitialStateHomeFeed).
        listCleared = true;
        // Likewise the profile notes now on screen (see clearedProfileNoteIds).
        try {
          for (const rawItem of profileStoreNotes()) {
            const id = profileNoteId(rawItem);
            if (id) clearedProfileNoteIds.add(id);
          }
        } catch {
          // store unreadable — nothing to remember
        }
        // And the album notes the board store still holds (see captureBoardStore).
        try {
          for (const rawNote of boardStoreNotes()) {
            const id = boardNoteId(rawNote);
            if (id) clearedBoardNoteIds.add(id);
          }
        } catch {
          // store unreadable — nothing to remember
        }
        // Also drop captured posts so Clear resets both lists together
        cachedPostItems = [];
        sendToContentScript({
          type: "DATA_CACHED",
          data: cachedListItems,
          count: 0,
          totalReceived: 0,
        });
        break;
    }
  });

  initHooks();
})();
