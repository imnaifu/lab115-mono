import { dateKey } from "@/lib/config";
import {
  CATEGORIES,
  FALLBACK_CATEGORY,
  PUBLISH_MIN_SCORE,
} from "@/lib/categories";
import { fetchAll } from "@/lib/fetcher";
import { mailDigest } from "@/jobs/mail";
import { dailyPhoto } from "@/lib/photo";
import { announcePublished } from "@/lib/ping";
import { commitAndPush, ensureRepo } from "@/lib/repo";
import { sourceOf } from "@/lib/sources";
import { isCompleteTake } from "@/lib/take";
import {
  readDigestFile,
  readWorking,
  relPathFor,
  shownArticles,
  retiredFor,
  writeChosenBodies,
  writeDigest,
  type WorkingArticle,
  type WorkingDigest,
} from "@/lib/store";
import {
  effectiveScore,
  publishable,
  scoreAll,
  summarizeSurvivors,
  verdictsFrom,
  type Verdict,
} from "@/lib/summarize";
import type { RawArticle } from "@/lib/fetcher";
import type {
  Article,
  Digest,
  ScoreFinding,
} from "@/lib/types";

/**
 * One lock for everything that touches the clone. The daily job and the
 * periodic sync both run git in the same working tree, and a fetch landing
 * mid-rebase would corrupt it.
 */
let running = false;

/**
 * Pull without generating anything.
 *
 * The pages read the clone off local disk, and the clone only used to move
 * when the container booted or the daily job fired. Anything pushed from
 * somewhere else — a laptop run, a backfill — stayed invisible to the site
 * until the next 07:00. This closes that window; it costs one `git fetch` and
 * never calls the model.
 */
export async function syncRepo(): Promise<boolean> {
  if (running) return false; // the daily run does its own pull
  running = true;
  try {
    await ensureRepo();
    return true;
  } finally {
    running = false;
  }
}

export interface RunOptions {
  /**
   * Do nothing if the repo already carries a digest for today.
   *
   * The scheduled run sets this: the day may already have been generated
   * somewhere else (a laptop run, an earlier container), and regenerating
   * would rewrite the file and pay for the model a second time for the same
   * day. A manual `npm run once` leaves it off so re-running is still possible.
   */
  skipIfPublished?: boolean;
  /**
   * Write the takes in this run — the default, and what every manual command
   * does — or leave them to the separate summary pipeline.
   *
   * THE SCHEDULED RUN SETS IT FALSE since 2026-12-04. At 07:00 it scores, picks
   * what publishes (`rank > 0`) and pushes; a pipeline outside this app adds
   * `summary` to those articles on the repo's main branch around 07:05; the
   * sync pulls it; `runAnnounce` mails and pings at 07:20. Until the first take
   * lands the site hides the day — see `isPending` in lib/store.
   */
  summarize?: boolean;
}

/**
 * Fetch the day and score it — the whole of `npm run score`.
 *
 * IT WRITES A CLEAN SLATE. Everything in the file it replaces is replaced:
 * there is no merge with what was there before, no carrying over of takes
 * written earlier, no branch on whether the day was already published. What
 * comes out is one thing — every article the window holds, each with a score —
 * and that is the only shape `npm run summary` ever has to read.
 *
 * The alternative was tried and it is worse than it looks. Carrying the takes
 * across makes re-scoring cheap, and it makes the file's contents depend on
 * what happened to be in it: the same command, run twice on the same day, has
 * different output the second time, and every reader downstream needs a branch
 * for "the summaries might already be here". A day is cheap to re-summarize
 * compared to being unable to say what a file contains.
 *
 * Every fetched article lands in `articles`, under the floor as well as over
 * it, because a score edited by hand has to be able to promote one. The floor
 * is applied later, by `publishFrom`.
 */
async function fetchAndScore(now: Date): Promise<WorkingDigest> {
  const date = dateKey(now);

  const { articles: raw, statuses, window } = await fetchAll(now);
  console.log(
    `[daily] fetched ${raw.length} article(s) from ` +
      `${statuses.filter((s) => s.ok).length}/${statuses.length} source(s)`,
  );

  const verdicts = await scoreAll(raw);

  const articles: WorkingArticle[] = raw
    .map((article) => {
      const verdict = verdicts.get(article.id);
      return {
        id: article.id,
        sourceId: article.sourceId,
        // The score pass decides the section (since 2026-12-04). The fallback
        // only stands in for an article whose reply never came back.
        category: verdict?.category ?? FALLBACK_CATEGORY,
        title: article.title,
        url: article.url,
        author: article.author,
        publishedAt: article.publishedAt,
        image: article.image,
        readingMinutes: article.readingMinutes,
        score: verdict?.score ?? 0,
        // Always written, and the baseline the file is read against: an edited
        // `score` is only recognisable as edited because this one did not move
        // with it.
        modelScore: verdict?.score ?? 0,
        rank: 0,
        ...(verdict?.judged ? { review: verdict.review } : {}),
        body: article.body,
      };
    })
    .sort(
      (a, b) => b.score - a.score || b.publishedAt.localeCompare(a.publishedAt),
    )
    .map((article, i) => ({ ...article, rank: i + 1 }));

  return {
    date,
    generatedAt: now.toISOString(),
    window: { from: window.from.toISOString(), to: window.to.toISOString() },
    stats: {
      fetched: raw.length,
      shown: articles.filter((a) => a.score >= PUBLISH_MIN_SCORE).length,
    },
    sources: statuses,
    articles,
  };
}

/**
 * Turn the working digest into the published one: apply the floor to the scores
 * as they now stand, summarize what clears it and still needs a take, then
 * write, push, and announce.
 *
 * SUMMARY OWNS THE FIELDS SCORE DOES NOT. It never rewrites a score — which is
 * also why an article whose `score` no longer matches its `modelScore` is
 * published saying so, rather than quietly rounded back.
 *
 * Assumes the clone is ready — every caller syncs first.
 */
async function publishFrom(
  working: WorkingDigest,
  now: Date,
  options: { summarize?: boolean } = {},
): Promise<Digest> {
  const summarize = options.summarize ?? true;
  const edited = working.articles.filter(
    (article) => article.score !== (article.modelScore ?? article.score),
  );
  if (edited.length) {
    console.log(
      `[daily] ${edited.length} score(s) set by hand: ` +
        edited
          .map((a) => `${a.modelScore}→${a.score} ${a.title}`)
          .join(" · "),
    );
  }

  // The summary pass wants RawArticles; the working file is exactly that plus
  // the judgement, so this is a projection rather than a re-fetch.
  const raw: RawArticle[] = working.articles.map((article) => ({
    id: article.id,
    sourceId: article.sourceId,
    title: article.title,
    url: article.url,
    author: article.author,
    publishedAt: article.publishedAt,
    image: article.image,
    readingMinutes: article.readingMinutes,
    // "" rather than undefined: an article the fetch could not bring back is
    // one with no text, which is a state the summary pass already understands.
    body: article.body ?? "",
  }));

  const verdicts: Map<string, Verdict> = verdictsFrom(
    working.articles.map((article) => ({
      id: article.id,
      judged: Boolean(article.review),
      score: article.score,
      review: article.review,
      category: article.category,
      titleZh: article.titleZh,
      titleEn: article.titleEn,
      summary: article.summary,
    })),
  );

  /**
   * ONE DECISION, then the work. `publishable` answers all four questions — the
   * per-source quota, `alwaysPublish`, the floor and MIN_PER_DIMENSION — and it
   * is the only place they are asked; see it in lib/summarize.ts for what each
   * one is for. What used to be here was a second copy of the same four
   * conditions, kept in step with that one by hand.
   *
   * It runs BEFORE the takes are written so the run pays for nothing it will not
   * draw, and the scores it reads are the ones in the working file, hand edits
   * included.
   */
  const eligible = publishable(raw, verdicts);

  /**
   * The page's own order: by score, ties by recency so it is deterministic.
   * The BOOSTED score (see scoreBoost in user-config), so the page agrees with
   * the ranking `publishable` cut the day's ceiling on; the card still shows
   * the article's own number.
   *
   * Unjudged and rejected articles are not here at all — they are in `sorted`
   * below, which is what the FILE is written from, because the file carries
   * every article the day held whether it published or not.
   *
   * COMPUTED BEFORE THE TAKES, a leftover of the days its first entry decided
   * which take an article got (the long read). Nothing in it reads a take, only
   * scores, so the order is harmless.
   */
  const ranked = [...eligible].sort((a, b) => {
    const diff = effectiveScore(b, verdicts) - effectiveScore(a, verdicts);
    return diff !== 0 ? diff : b.publishedAt.localeCompare(a.publishedAt);
  });

  /**
   * ONE TAKE FOR EVERY ARTICLE — see TAKE_SYSTEM in lib/summarize.
   *
   * THE DAY'S ONE LONG READ WAS PICKED HERE until 2026-12-01: the top of
   * `ranked` got a retelling with headings and a 「为什么值得读」, everything else
   * a short recommendation, and the page badged it 「今日长文」. All three are
   * gone; every article gets the same take in the same band.
   */
  if (summarize) {
    await summarizeSurvivors(eligible, verdicts);
  } else {
    console.log(
      `[daily] no takes in this run — ${eligible.length} article(s) chosen, ` +
        `left to the summary pipeline`,
    );
  }

  /**
   * EVERY article the day held — what the FILE is written from, and so the
   * order the page shows (`shownArticles` reads file order). One list,
   * published and rejected together: see the note on `articles` below for why
   * the two-list version was worse.
   *
   * By the BOOSTED score — the same order as `ranked`. This used to sort by the
   * raw score, which put the page out of step with the ranking that chose what
   * to publish whenever a boosted source was involved. (The long read used to be
   * pinned first; it was `ranked[0]` anyway, so the order is unchanged.)
   */
  const sorted = [...raw].sort((a, b) => {
    const diff = effectiveScore(b, verdicts) - effectiveScore(a, verdicts);
    return diff !== 0 ? diff : b.publishedAt.localeCompare(a.publishedAt);
  });

  // Only when the score pass actually spoke. An article it never answered for
  // would otherwise carry five zeroes, which reads like a review that scored
  // everything at rock bottom rather than a review that never happened.
  //
  // Typed as ScoreFinding rather than inferred: `Object.values` on an
  // interface with no index signature falls back to `any[]`, so the previous
  // version of this check tested `.length` on what are now objects and
  // silently evaluated false for every article — no review reached the file.
  const reviewOf = (id: string) => {
    const review = verdicts.get(id)?.review;
    const filled =
      review &&
      (Object.values(review) as ScoreFinding[]).some(
        (finding) => finding.score > 0,
      );
    return filled ? { review } : {};
  };

  /**
   * The model's own number, and whether something overruled it.
   *
   * `modelScore` IS ALWAYS WRITTEN. It was briefly written only when it
   * differed, to save a field on the articles nobody had touched — and that
   * made editing a score in an already-published digest untraceable, because
   * the file it was edited in had no baseline to compare against. The baseline
   * has to survive in the published record for the trace to mean anything.
   */
  const byId = new Map(working.articles.map((a) => [a.id, a]));
  const scoringOf = (id: string) => {
    const article = byId.get(id);
    const model = article?.modelScore;
    if (model === undefined) return {};
    return {
      modelScore: model,
      ...(model !== article!.score ? { scoredBy: "human" as const } : {}),
    };
  };


  // Everything `publishable` allowed gets a full card. No overflow and nothing
  // folded: an article's section comes from the model's classification and its
  // place inside that section from its score. The only thing that can still
  // stop one here is a take that never came back — see `unsummarized` below.
  const perCategory = new Map<string, number>();
  for (const item of ranked) {
    const category = verdicts.get(item.id)?.category ?? FALLBACK_CATEGORY;
    perCategory.set(category, (perCategory.get(category) ?? 0) + 1);
  }
  console.log(
    `[daily] sections — ${CATEGORIES.map(
      (c) => `${c.name} ${perCategory.get(c.id) ?? 0}`,
    ).join(", ")}`,
  );

  /**
   * An article past `publishable` without a take in both languages is not
   * publishable, and this is where that becomes visible rather than shipping an
   * empty card.
   *
   * It happens when both of the summary pass's asks for that article come back
   * incomplete: pass 2 clears each article's fields before asking and writes
   * them back only on a whole reply, and pass 3 gives every incomplete take
   * exactly one more ask (see the note on retries at the top of
   * lib/summarize.ts). Two failures is the whole story — there is nothing after
   * them — and on a re-run this can still take away a take the article had a
   * minute earlier.
   *
   * "Incomplete" includes an English half that did not come back on its own,
   * which pass 3 already re-asks for. That case has not happened in the 172
   * articles on disk, so this line is expected to stay quiet; it is the only
   * alarm for it if it stops being true.
   */
  // Only meaningful when this run wrote takes: without them every chosen
  // article is "unsummarized" by design, and the pipeline fills them in later.
  const unsummarized = summarize
    ? ranked.filter((item) => !isCompleteTake(verdicts.get(item.id)))
    : [];
  if (unsummarized.length) {
    console.error(
      `[daily] ${unsummarized.length} article(s) cleared the floor but have ` +
        `no summary and are being held back: ` +
        unsummarized.map((item) => item.title).join(" · "),
    );
  }

  /**
   * What actually reaches the page: past `publishable` AND carrying a take in
   * BOTH languages.
   *
   * IT USED TO BE THE CHINESE ALONE, on the reasoning in `summaryFor` — that an
   * English reader is better served by the Chinese take than by a headline over
   * an empty card. That reasoning still holds for the ARCHIVE, which is why the
   * fallback stays; it stops holding for a run happening now, because the
   * English half no longer fails alone. Over the 172 published articles on disk
   * there is not one missing `en`, so requiring it costs nothing and buys the
   * thing the fallback was covering for: /en never quietly serves Chinese.
   */
  // Without takes in this run, "published" is the choice alone: every article
  // past `publishable` gets its `rank`, which is what the summary pipeline reads
  // to know which ones to write, and what `isPending` reads until it has.
  const published = new Set(
    ranked
      .filter((item) => !summarize || isCompleteTake(verdicts.get(item.id)))
      .map((item) => item.id),
  );
  console.log(
    `[daily] ${published.size} published, ` +
      `${sorted.length - published.size} not`,
  );

  /**
   * ONE LIST: every article the day held, published or not.
   *
   * `summary` is what separates them, and `rank` is only meaningful on the ones
   * that have it — see `Digest.articles`. Sorted by score throughout, so the
   * file reads top to bottom as the day's ranking with the cut-off somewhere in
   * the middle.
   *
   * IT WAS TWO LISTS. `articles` held what shipped and `rejected` held four
   * fields per turned-down article, and the split cost more than it bought:
   * acting on a rejection later meant reconstructing an article from a title
   * and a url, and the two lists had to be kept in step by whoever wrote them
   * — the first version of that dropped every article that was over the floor
   * with no summary, which landed in neither.
   */
  let position = 0;
  const articles: Article[] = sorted.map((item) => {
    const verdict = verdicts.get(item.id)!;
    const shown = published.has(item.id);
    /**
     * WRITTEN FOR EXACTLY THE ARTICLES THAT PUBLISHED, because `summary` is not
     * a record of what was written — it IS the published flag, read that way by
     * `shownArticles` in lib/store.ts and documented that way on the field in
     * lib/types.ts.
     *
     * It used to be written for any article holding a Chinese take, which
     * agreed with `published` only because the two tested the same expression.
     * A take can outlive the decision to publish it: `npm run summary` reads a
     * working file an earlier run already summarized, so an article that has
     * since failed a gate — a score edited down, a source that now loses its
     * slot to a higher-scoring sibling — carries a take that must not put it
     * back on the page.
     *
     * The English half is still spread conditionally rather than asserted: a
     * shown article always has it now, and this stays correct if that ever
     * loosens again.
     */
    // A chosen article with no take yet (the scheduled run) gets its rank and
    // no `summary`: the pipeline adds it, and until then the page holds it back.
    const hasTake = shown && isCompleteTake(verdict);
    const take = hasTake
      ? {
          summary: {
            zh: verdict.zh,
            ...(verdict.en ? { en: verdict.en } : {}),
          },
        }
      : {};
    return {
      id: item.id,
      sourceId: item.sourceId,
      category: verdict.category,
      title: item.title,
      // Omitted rather than stored empty, so the field's absence means the
      // same thing in a digest written today as in one written before it
      // existed: there is no Chinese headline to show.
      ...(verdict.titleZh ? { titleZh: verdict.titleZh } : {}),
      // Omitted rather than written empty, the same rule as titleZh beside it:
      // an absent field means "no rewrite", not "a rewrite that was blank".
      ...(verdict.titleEn ? { titleEn: verdict.titleEn } : {}),
      url: item.url,
      author: item.author,
      publishedAt: item.publishedAt,
      image: item.image,
      readingMinutes: item.readingMinutes,
      score: verdict.score,
      ...scoringOf(item.id),
      // Position among the PUBLISHED articles. 0 on the rest: they have no
      // place on a page, and numbering them would make one field two measures.
      rank: shown ? (position += 1) : 0,
      // Published articles only, like `rank`: an article that did not publish
      // has no take, so it has no form either. Always "short" now — the one
      // take, shown whole in the list; "long" survives only in archived digests.
      ...(hasTake ? { form: "short" as const } : {}),
      ...reviewOf(item.id),
      ...take,
    };
  });

  /**
   * The photograph, resolved BEFORE the literal below rather than inside it.
   *
   * `working.date`, not `now`: this step can run hours after the scoring (`npm
   * run summary`) or against a date long past (the backfill), and the day being
   * written is the day whose picture belongs on it — the same reasoning as the
   * `window` field just below.
   *
   * No try/catch here, and that is not an oversight: `dailyPhoto` returns null
   * for every failure it can have, precisely so that a slow Wikimedia cannot
   * take a day's takes down with it. A photo is decoration; the takes are the
   * product.
   */
  const photo = await dailyPhoto(working.date);

  /**
   * WHAT THE PREVIOUS WRITE OF THIS DAY PUBLISHED — read before this one
   * overwrites it.
   *
   * A day's file is replaced whole, and a rerun can come back with a different
   * set of articles: `2026-08-26.json` was written three times and the third
   * write dropped an article that was by then indexed at position 8 and was the
   * highest-impression page this site had. Its URL has 404'd ever since.
   *
   * This is the only moment that loss is visible. After `writeDigest` the
   * previous set is gone from disk, and the job that assembled `articles` above
   * worked from a fresh fetch — it has no idea what it is about to remove. So the
   * diff happens here, against the file, and lands in `retired` below.
   */
  const previous = await readDigestFile(working.date);

  const digest: Digest = {
    date: working.date,
    generatedAt: now.toISOString(),
    // From the working file, not recomputed: `npm run summary` can run hours
    // after the scoring, and a window derived from ITS clock would claim the
    // day scanned a stretch of time it never looked at.
    window: working.window,
    stats: {
      // Both read off the one list now: everything the day held, and the part
      // of it that reached the page.
      fetched: articles.length,
      shown: published.size,
    },
    sources: working.sources,
    articles,
    // Omitted rather than written as null, so a day with no photo looks the same
    // as a day from before there were photos — one absent field, one branch in
    // the renderer.
    ...(photo ? { photo } : {}),
    // NO `rejected`. It is a legacy field — archived digests carry one and
    // `Digest` still declares it so they parse — and writing it here would put
    // every turned-down article in the file twice.
  };

  /**
   * The gravestones, written only when there are any.
   *
   * ASSIGNED AFTER THE LITERAL because `retiredFor` needs the finished `digest`
   * to know what is still live — an article that came back after a bad run must
   * come OFF the list, not sit on it redirecting away from a page that exists.
   *
   * Omitted when empty, the same rule as `photo` above: a day that never dropped
   * anything should read identically to a day from before this field existed.
   */
  const retired = retiredFor(previous, digest);
  if (retired.length) {
    digest.retired = retired;
    console.log(
      `[daily] ${retired.length} 篇已发布文章不在本轮结果里，URL 转为墓碑重定向: ${retired
        .map((entry) => entry.slug)
        .join(", ")}`,
    );
  }

  // Writing the same path the working file lives at is what drops the bodies:
  // `digest` has no `body` anywhere, so the file that lands in git is the
  // published shape and nothing has to strip anything.
  const rel = await writeDigest(digest);
  // The chosen articles' text goes out in the same commit, in its own file, so
  // the summary pipeline reads what this run read instead of re-fetching it —
  // see writeChosenBodies in lib/store.ts. Only on a run that leaves the takes
  // to the pipeline: one that wrote them itself has no reader for the file.
  const bodiesRel = summarize
    ? null
    : await writeChosenBodies(
        digest.date,
        Object.fromEntries(
          raw
            .filter((article) => published.has(article.id))
            .map((article) => [article.id, article.body]),
        ),
      );
  await commitAndPush(
    bodiesRel ? [rel, bodiesRel] : [rel],
    `daily: ${digest.date} — ${digest.stats.fetched} article(s)`,
  );

  /**
   * NOW TELL THE OUTSIDE WORLD, before the mail and after the commit.
   *
   * Before the mail because these are cheap and it is not: two POSTs against a
   * ten-second timeout, versus a broadcast that cannot be recalled. After the
   * commit because the URLs being announced have to resolve when somebody
   * follows them — and by this line they do, since the pages read the clone that
   * `writeDigest` just wrote.
   *
   * IT CANNOT FAIL THE RUN and needs no catch here, unlike `mailDigest` below:
   * every request inside it is already wrapped, because an index that did not
   * hear about today is the slow path this feature exists to skip, not a reason
   * to lose the digest. See lib/ping.ts.
   *
   * NOT IN THE SCHEDULED RUN since 2026-12-04: it writes no takes, so the pages
   * would be pinged before there is anything on them. `runAnnounce` pings at
   * 07:20, once the takes have landed.
   */
  if (summarize) await announcePublished(digest);

  /**
   * The share images are NOT rendered here. They are drawn the first time
   * somebody actually opens a share sheet — see lib/poster-serve.ts.
   *
   * This step used to render every image of every article in both languages, on
   * the argument that one tap should not cost three to seven Satori renders. It
   * bought that at a fixed price: a minute of CPU every morning drawing the whole
   * day in both languages, most of which nobody shares. A cold render is ~0.6s for
   * the cover part and ~0.1s for each page of prose, the sheet asks for every part
   * at once, and it already has a four-second budget and a spinner to spend it
   * behind — see PREPARE_WAIT_MS in ShareButton. So the work is now paid for by
   * the shares that happen rather than by the ones that might.
   *
   * THE RETENTION SWEEP THAT USED TO CLOSE THIS STEP IS GONE TOO, along with the
   * disk cache it swept. Nothing this job does touches a poster now; they are
   * drawn per request and cached only by `cache-control`. See lib/poster-serve.
   */
  /**
   * LAST, AND UNABLE TO FAIL THE RUN.
   *
   * Last because it is the slowest and least reversible thing here: the digest
   * is already committed and the posters are drawn per request for whoever
   * follows a link. An email cannot be recalled, so it goes when everything it
   * points at is standing.
   *
   * A Resend outage must not cost the day its digest — hence the catch:
   * `npm run mail -- <date>` sends it afterwards, and the broadcast name makes
   * that safe to run more than once.
   */
  // Not in the scheduled run either — same reason as the pings above.
  if (summarize) {
    await mailDigest(digest).catch((error) =>
      console.error("[daily] mail failed:", error),
    );
  } else {
    console.log("[daily] mail and pings wait for the takes — see runAnnounce");
  }

  console.log(
    `[daily] run done — ${digest.stats.shown} shown of ` +
      `${digest.stats.fetched} in the file`,
  );
  return digest;
}

/**
 * One full run: pull → fetch → score → summarize → rank → write JSON → push →
 * announce → mail. What the cron fires, and what `npm run once` still does.
 *
 * The digest is written and pushed even when nothing was found, so every date
 * has a file and the site can render an honest "今日无更新" instead of silently
 * showing yesterday.
 *
 * It never writes the working file: the two halves run back to back in memory,
 * so the only thing that reaches disk is the published digest. A scheduled run
 * that stopped in the middle would otherwise leave the clone dirty and the day
 * half-written, which is a worse failure than the one it would be recovering
 * from.
 *
 * Returns null only when `skipIfPublished` short-circuited the run.
 */
export async function runDaily(
  now = new Date(),
  options: RunOptions = {},
): Promise<Digest | null> {
  if (running) throw new Error("a run is already in progress");
  running = true;

  try {
    const date = dateKey(now);
    console.log(`[daily] run start — ${date}`);

    await ensureRepo();

    // AFTER the pull, never before: a clone that is behind origin would report
    // today as missing and regenerate a day that already exists upstream.
    if (options.skipIfPublished) {
      // The file as-is: a day still waiting for its takes IS published as far
      // as this run is concerned, and regenerating it would wipe them.
      const published = await readDigestFile(date);
      if (published) {
        console.log(
          `[daily] ${date} is already published ` +
            `(${published.stats.fetched} article(s), generated ` +
            `${published.generatedAt}) — skipping`,
        );
        return null;
      }
    }

    const working = await fetchAndScore(now);
    return await publishFrom(working, now, { summarize: options.summarize });
  } finally {
    running = false;
  }
}

/**
 * The scheduled run's other half: mail and search-engine pings for today, once
 * the summary pipeline has added the takes. ANNOUNCE_CRON fires it at 07:20,
 * after the 07:15 sync.
 *
 * PULLS FIRST, so it reads the takes even if they landed after the last sync.
 *
 * NO TAKES, NO MAIL AND NO PINGS — skipped with a warning rather than sent with
 * bare headlines, and a pinged URL a crawler would find empty is worse than one
 * pinged late. Re-send by hand with `npm run mail -- <date>` once they are in.
 * A mail already sent for the day (a manual `npm run once`) is skipped by
 * `mailDigest`'s own check on the broadcast name.
 */
export async function runAnnounce(now = new Date()): Promise<void> {
  if (running) {
    console.warn("[daily] announce skipped — a run is in progress");
    return;
  }
  running = true;
  try {
    const date = dateKey(now);
    await ensureRepo();
    const digest = await readDigestFile(date);
    if (!digest) {
      console.warn(`[daily] announce — no digest for ${date}, nothing to send`);
      return;
    }
    const withTake = shownArticles(digest).length;
    if (withTake === 0) {
      console.warn(
        `[daily] announce — ${date} has no takes yet, skipping mail and pings`,
      );
      return;
    }
    console.log(`[daily] announce — ${date}, ${withTake} article(s) with a take`);
    await announcePublished(digest);
    await mailDigest(digest).catch((error) =>
      console.error("[daily] mail failed:", error),
    );
  } finally {
    running = false;
  }
}

/**
 * The first half alone: `npm run score`.
 *
 * Writes the day's digest file with every fetched article and its score, and
 * stops there — no commit, no push, no summaries. The file is left dirty in
 * the clone on purpose: that is the thing you open and edit.
 *
 * IT DOES NOT KEEP THE TAKES. `fetchAndScore` rebuilds every record from the
 * feeds and writes no `summary` field, so re-scoring a day that was already
 * summarized throws its takes away — see the note at the top of score-cli.ts,
 * which is the authority on this and says so at length. This comment claimed
 * the opposite for a while; the code never did it.
 */
export async function runScore(
  now = new Date(),
): Promise<{ working: WorkingDigest; path: string }> {
  if (running) throw new Error("a run is already in progress");
  running = true;

  try {
    const date = dateKey(now);
    console.log(`[daily] score start — ${date}`);

    await ensureRepo();

    const working = await fetchAndScore(now);
    const rel = await writeDigest(working);
    return { working, path: rel };
  } finally {
    running = false;
  }
}

/**
 * The second half alone: `npm run summary`.
 *
 * IT ONLY WRITES THE SUMMARY SIDE, and it does so unconditionally: read the
 * day's file, apply the floor to the scores as they now stand, ask for a take
 * for everything above it, write the result. No score is recomputed, no article
 * is re-fetched, and there is no branch on what state the file is in — the file
 * is whatever `npm run score` left plus whatever you edited, and that is a
 * complete input by construction.
 *
 * THE READ HAPPENS BEFORE `ensureRepo()`, which is the opposite of the ordering
 * every other path here uses and is not an oversight: the scores you edited are
 * uncommitted working-tree changes, and the sync resets the clone hard to
 * origin whenever there is nothing local to preserve. Reading first means the
 * edits are already in memory when that happens.
 *
 * RUN TWICE AND EVERY TAKE IS REWRITTEN. This used to be the opposite — an
 * article that already had a take was skipped, so a second run changed nothing
 * but `generatedAt` — and re-running is now the way to replace a take that came
 * back wrong, rather than hand-editing the file.
 *
 * Every article's fields are cleared before its own request and written back
 * only on a whole reply, so a failed rewrite leaves that article with no take
 * and `unsummarized` below holds it off the page. On a day that has already
 * been published the bodies are gone, so the rewrite works from headlines —
 * re-score that date first if the day is meant to be genuinely redone. All of
 * that falls out of the summary pass itself rather than from a check here.
 */
export async function runPublish(
  date: string,
  now = new Date(),
): Promise<Digest> {
  if (running) throw new Error("a run is already in progress");
  running = true;

  try {
    const working = await readWorking(date);
    if (!working) {
      throw new Error(
        `no digest for ${date} at ${relPathFor(date)} — run ` +
          `\`npm run score\` first`,
      );
    }

    await ensureRepo();

    const withTake = working.articles.filter((a) => a.summary).length;
    console.log(
      `[daily] publish start — ${date} ` +
        `(${working.articles.length} in the file` +
        (withTake ? `, ${withTake} already with a take` : "") +
        `)`,
    );
    return await publishFrom(working, now);
  } finally {
    running = false;
  }
}
