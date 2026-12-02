/**
 * Sending an event to the analytics already on the page.
 *
 * WHY THIS EXISTS AT ALL: the site had page views and nothing else. The share
 * sheet is the heaviest thing in the codebase — the sheet and the poster layout
 * are over 1,300 lines between them — and not one of its outcomes was measured,
 * so every decision about it, including which destination tiles deserve the row,
 * rested on a guess. Same for the reader's actual exit: a digest exists so that
 * most of the time you do NOT have to open the original, and how often that bet
 * pays off was unknowable.
 *
 * NO SDK. It calls the `gtag` that `Analytics` already loads, and adds nothing
 * to the bundle but this function.
 *
 * AND UMAMI, WITH THE SAME NAME AND PARAMS. GA is blind to mainland readers, so
 * every event goes to both; Umami also breaks a param out with no registration
 * step, which GA does not (see `outcome` on `mail_subscribe`).
 */

/** GA's global, as much of it as this file uses. */
type Gtag = (command: "event", name: string, params?: EventParams) => void;

/** Umami's global, as much of it as this file uses. */
type Umami = { track: (name: string, data?: EventParams) => void };

export type EventParams = Record<string, string | number | boolean>;

/**
 * Every event this site sends, named once.
 *
 * A UNION RATHER THAN `string`, because the failure mode of a typo here is
 * invisible: GA4 accepts any event name and files `shre_open` as its own event
 * forever, so the report shows a number that is quietly missing some of its
 * clicks. The compiler is the only thing that can catch that.
 *
 * Kept flat and snake_case to match GA4's own conventions for custom events.
 */
export type TrackEvent =
  /** The reader left for the original article. The digest's counter-metric. */
  | "read_original"
  /** The share sheet was opened — one per press, before the posters are ready. */
  | "share_open"
  /** The posters finished (or the wait was cut short) and the sheet appeared. */
  | "share_ready"
  /** A destination inside the sheet was chosen. */
  | "share_target"
  /** How the OS handover actually ended — with files, without, or dismissed. */
  | "share_result"
  | "copy_link"
  | "save_image"
  /** A preview that failed twice. Diagnostic: it means a poster is not arriving. */
  | "poster_failed"
  /**
   * A summary was opened from a list row — the way in to one article's take.
   *
   * IT REPLACES `category_tab`, which went with the tabs themselves: the lists
   * are flat now and there is nothing to filter. This is the number that says
   * whether a list of headlines and claims is doing its job, and it reads against
   * `read_original` on the same row — one is a reader staying, the other is a
   * reader leaving.
   */
  | "summary_open"
  /** The language switch, which has just come back from being hidden. */
  | "lang_switch"
  /**
   * THREE MEMBERS WERE REMOVED FROM HERE, and the removal matters more than the
   * usual dead-code tidy-up: `all_days_open`, `archive_open` and `home_open`.
   *
   * Each one named a link that no longer exists — the day page's end-of-page way
   * into the archive, the front page's 「更多」 plus the archive's old numbered
   * pager, and the archive's end-of-page way back to the front page. All three
   * went with the rounds that gave the archive month browsing and stripped the
   * duplicate end-of-page cards.
   *
   * WHY LEAVING THEM WOULD HAVE BEEN WORSE THAN DEAD CODE. The note above says
   * this is a union rather than `string` because a typo is invisible in GA4. A
   * member with no emitter is the same failure wearing different clothes: it
   * reads in the report as an event with a count of zero, which looks like
   * "nobody presses it" rather than "nothing sends it". The compiler cannot
   * catch that one — only deleting the member can.
   *
   * `today_open` WAS IN TRACKING.md AND NEVER IN THIS UNION, documented as
   * 「归档 → 今天」. That link is gone too, and the doc row went with these. If
   * the bar's 今天 should be measured now that it leads to `/today`, the honest
   * event is `day_open` with a new `from=header` — see the note in SiteHeader
   * about why adding one there is a change to the analytics contract and not a
   * markup change.
   */
  /**
   * A source's page was opened — from the list at `/s`, or from the front page's
   * way in to it (`from` says which).
   *
   * THE COUNTER-QUESTION TO BUILDING THOSE PAGES AT ALL. They exist as a landing
   * surface for search rather than as a control a regular reader needs, so the
   * number worth knowing is not how often it is pressed but whether it is pressed
   * by anybody who is already here. A flat zero against rising search traffic is
   * the pages working exactly as intended; a flat zero against no search traffic
   * says they are twenty-five pages nobody asked for.
   */
  | "source_open"
  /**
   * A topic page was opened — from an article's own topic link, from the
   * sibling row at the foot of another topic, or from a topic's pager (`from`
   * says which).
   *
   * THE SAME COUNTER-QUESTION `source_open` ASKS, and worth restating because
   * the answer is read the same way: topic pages exist as a landing surface for
   * search rather than as a control a regular reader needs. A low number here
   * against rising organic traffic to `/topic/*` is the pages working as
   * designed; a low number against no organic traffic says they are eight pages
   * nobody asked for.
   *
   * `from=article` is the one value that also measures something else — whether
   * a reader who has just finished a take wants more of the same subject, which
   * is the question the related block answers from the other direction.
   */
  | "topic_open"
  /** The masthead's install control was pressed — one per press, whether or not
   *  the browser had a native offer to make (`can_prompt` says which). */
  | "install_open"
  /**
   * How the browser's own install dialog ended. Only ever sent where there was
   * one to show, so `install_open` with `can_prompt` true and no `install_prompt`
   * after it means the reader read the steps and closed the sheet.
   */
  | "install_prompt"
  /**
   * The pull-to-refresh gesture completed. THE ONE NUMBER that says whether the
   * installed app is being used as an app — a reader who pulls is a reader who
   * came back to the same window rather than opening a new tab.
   */
  | "pull_refresh"
  /**
   * The subscribe form was submitted. NOT a subscriber — double opt-in means the
   * reader still has to open a mail and follow a link, and the two numbers are
   * different questions: this one is whether the form is found and wanted at
   * all, and the gap between it and the contact count in Resend is how much the
   * confirmation step costs.
   *
   * `outcome` carries what the server said, so a spike in `error` is visible
   * here rather than only in the container's log.
   */
  | "mail_subscribe"
  /** A single day opened — from a row on the home page's list, or from an article
   *  page (`from` says which). */
  | "day_open"
  /**
   * A 「添加到 Chrome」 was pressed — the front page's or the bar's, `from` says
   * which — on its way to the Chrome Web Store. A click, NOT an install — the
   * store's own numbers are the installs, and the gap between the two is what
   * the listing loses.
   */
  | "ext_install"
  /**
   * The floating back-to-top button was pressed. Says whether the pages are long
   * enough that readers actually want the trip back — if this stays near zero the
   * button is furniture and can go.
   */
  | "back_to_top";

/**
 * Fire and forget.
 *
 * SILENT WHEN THERE IS NO `gtag`, which is the normal case in three situations
 * and none of them is an error: development, where `Analytics` renders nothing on
 * purpose; a reader with a blocker; and the window between first paint and the
 * script loading, which is exactly when the fastest reader clicks something.
 *
 * In development it logs instead, so the events can be checked without a GA
 * property to send them to.
 */
export function track(event: TrackEvent, params?: EventParams): void {
  if (typeof window === "undefined") return;

  // Before the gtag check, not after it: a reader whose GA is blocked is exactly
  // the one Umami is here to count.
  const umami = (window as unknown as { umami?: Umami }).umami;
  umami?.track(event, params);

  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (!gtag) {
    if (process.env.NODE_ENV !== "production") {
      console.debug("[track]", event, params ?? {});
    }
    return;
  }
  gtag("event", event, params);
}
