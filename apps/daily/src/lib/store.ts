import fs from "node:fs/promises";
import path from "node:path";
import { REPO_SUBDIR } from "./config";
import { articleSlug, idFromSlug } from "./links";
import { REPO_PATH } from "./paths";
import type { ScoredEntry } from "./stats";
import type {
  Article,
  Digest,
  PublishedArticle,
  RetiredArticle,
} from "./types";

/**
 * Read/write side of the git clone. There is no index file: the archive list
 * is produced by walking the directory, so the filesystem and the repo can
 * never disagree about which days exist.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** `daily/2026/08/2026-08-10.json`, relative to the repo root. */
export function relPathFor(date: string): string {
  const [year, month] = date.split("-");
  return path.join(REPO_SUBDIR, year, month, `${date}.json`);
}

function absPathFor(date: string): string {
  return path.join(REPO_PATH, relPathFor(date));
}

/**
 * THE HALF-DONE DIGEST: what `npm run score` leaves on disk for `npm run
 * summary` to finish, written to the SAME path as the published file.
 *
 * There is no separate plan file, and that is the point — the thing you edit is
 * the thing that gets published, so there is no second format to learn and no
 * question of which one is authoritative. Two commands, two halves of the
 * record: `score` writes `score` / `modelScore` / `review` / `category`,
 * `summary` writes `summary` / `titleZh` / `titleEn`, and neither reads the
 * other's back to decide anything. (`category` was the summary half's until
 * 2026-12-04; the summary pass now carries it through untouched.)
 *
 * ONE difference from a published digest, and it is temporary: every article
 * carries its `body`. The summary pass needs it, and re-fetching instead would
 * mean summarizing a different text than the one that was scored — an HN item's
 * third-party page can be gone hours later. Nothing strips them on the way out:
 * `publishFrom` builds `Digest` objects, which have no `body` field anywhere.
 *
 * The list itself does not change shape. A digest already holds every article
 * the window produced, published or not (see `Digest.articles`), so the
 * half-done file is that same list with no takes written yet.
 *
 * IT IS NEVER COMMITTED. `score` writes the file and stops; the working tree is
 * dirty until `summary` runs. That is also why `summary` reads this file BEFORE
 * calling `ensureRepo()` — the sync does `git reset --hard origin/BRANCH` when
 * there is nothing local to preserve, which would throw the edited scores away.
 */
export interface WorkingArticle extends Article {
  /**
   * Plain text, already truncated to BODY_CHAR_LIMIT — see RawArticle.
   *
   * Optional because this type also reads back a PUBLISHED digest, which
   * carries none. An article with no body cannot be summarized; it is held back
   * and said so, rather than summarized from its headline.
   */
  body?: string;
}

export interface WorkingDigest extends Omit<Digest, "articles"> {
  articles: WorkingArticle[];
}

/** null when that day was never scored — or when it was published, since a
 *  published digest carries no bodies. The caller decides what that means. */
export async function readWorking(date: string): Promise<WorkingDigest | null> {
  // The file as it is: a working digest is exactly the state the site hides.
  const digest = (await readDigestFile(date)) as WorkingDigest | null;
  return digest;
}

/**
 * The articles a page shows: the ones that came back with a take.
 *
 * THE ONE PLACE THE FLOOR IS READ BACK. A digest carries every article the
 * window held in a single list — see `Digest.articles` — and `summary` is what
 * separates the published from the merely considered. Every renderer goes
 * through here, which is why it returns the narrowed type: a component that
 * reached into `digest.articles` itself would be handed entries with no take
 * and would not compile.
 *
 * Order is preserved, and the writer already sorted the list by rank.
 */
export function shownArticles(digest: Digest): PublishedArticle[] {
  return digest.articles.filter(
    (article): article is PublishedArticle => article.summary !== undefined,
  );
}

export async function writeDigest(
  digest: Digest | WorkingDigest,
): Promise<string> {
  const rel = relPathFor(digest.date);
  const abs = path.join(REPO_PATH, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, `${JSON.stringify(digest, null, 2)}\n`, "utf8");
  return rel;
}

/** `daily/2026/08/2026-08-10.bodies.json`, beside that day's digest. */
export function bodiesRelPathFor(date: string): string {
  return relPathFor(date).replace(/\.json$/, ".bodies.json");
}

/**
 * The original text of the day's chosen articles, `{ [article id]: body }`,
 * pushed beside the digest for the summary pipeline to read.
 *
 * A SEPARATE FILE, NOT A FIELD ON THE DIGEST: the digest is what the page
 * reads and it stays body-free (see lib/body-cache.ts). The pipeline that
 * writes the takes runs elsewhere and used to re-fetch every original itself,
 * which fails on exactly the sources this job can read and it cannot — a site
 * whose robots.txt turns AI crawlers away, a page that only the feed carries
 * whole. 2026-12-05: 7 chosen, 3 never got a take for that reason.
 *
 * `listDigestFiles` cannot mistake it for a day: "2026-08-10.bodies" fails
 * DATE_RE.
 *
 * Returns null and writes nothing when there is no text to write. A rerun
 * works from a file whose bodies were already dropped, and an empty write
 * would replace the copy the first run pushed.
 */
export async function writeChosenBodies(
  date: string,
  bodies: Record<string, string>,
): Promise<string | null> {
  const held = Object.fromEntries(
    Object.entries(bodies).filter(([, body]) => body.trim() !== ""),
  );
  if (Object.keys(held).length === 0) return null;
  const rel = bodiesRelPathFor(date);
  const abs = path.join(REPO_PATH, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, `${JSON.stringify(held, null, 2)}\n`, "utf8");
  return rel;
}

/**
 * null when that day was never generated (or the clone isn't there yet).
 *
 * THE FILE AS IT IS ON DISK, pending or not — for the jobs and the admin pages.
 * Everything a reader sees goes through `readDigest` below, which hides a day
 * whose takes have not landed yet.
 */
export async function readDigestFile(date: string): Promise<Digest | null> {
  if (!DATE_RE.test(date)) return null; // also blocks path traversal via [date]
  try {
    const raw = await fs.readFile(absPathFor(date), "utf8");
    return JSON.parse(raw) as Digest;
  } catch {
    return null;
  }
}

/** Every generated date, newest first, pending days included. Walks
 *  daily/<yyyy>/<mm>/. The site lists through `listDates` instead. */
export async function listDigestFiles(): Promise<string[]> {
  const root = path.join(REPO_PATH, REPO_SUBDIR);
  const dates: string[] = [];

  let years: string[];
  try {
    years = await fs.readdir(root);
  } catch {
    return []; // repo not cloned yet — the pages render an empty state
  }

  for (const year of years) {
    let months: string[];
    try {
      months = await fs.readdir(path.join(root, year));
    } catch {
      continue;
    }
    for (const month of months) {
      let files: string[];
      try {
        files = await fs.readdir(path.join(root, year, month));
      } catch {
        continue;
      }
      for (const file of files) {
        const date = file.replace(/\.json$/, "");
        if (file.endsWith(".json") && DATE_RE.test(date)) dates.push(date);
      }
    }
  }

  return dates.sort().reverse();
}

/**
 * A day the scheduled run has CHOSEN articles for whose takes have not landed.
 *
 * Since 2026-12-04 the 07:00 run writes no takes: it scores, picks what
 * publishes (`rank > 0`), pushes, and a separate pipeline adds `summary` to
 * those articles on the repo's main branch a few minutes later. Until the first
 * take arrives the day has nothing to show, and the site hides it outright —
 * no page, no place in any list — rather than rendering an empty edition.
 *
 * `rank > 0` is what separates this from a day that genuinely published
 * nothing (every article under the floor, every source down), which still
 * renders as 「今日无更新」. Across the whole archive before this change, `rank > 0`
 * and "has a summary" picked out exactly the same articles, so no archived day
 * reads as pending.
 */
export function isPending(digest: Digest): boolean {
  return (
    shownArticles(digest).length === 0 &&
    digest.articles.some((article) => article.rank > 0)
  );
}

/**
 * `isPending` per file, keyed by its mtime. `listDates` runs on nearly every
 * request and would otherwise parse every day's JSON each time; a stat per file
 * is all a request pays once the cache is warm. The sync's `git reset --hard`
 * rewrites a file when the takes land, which moves the mtime and drops the entry.
 */
const pendingCache = new Map<string, { mtimeMs: number; pending: boolean }>();

async function pendingOnDisk(date: string): Promise<boolean> {
  let mtimeMs: number;
  try {
    mtimeMs = (await fs.stat(absPathFor(date))).mtimeMs;
  } catch {
    return false;
  }
  const cached = pendingCache.get(date);
  if (cached && cached.mtimeMs === mtimeMs) return cached.pending;
  const digest = await readDigestFile(date);
  const pending = digest ? isPending(digest) : false;
  pendingCache.set(date, { mtimeMs, pending });
  return pending;
}

/** The site's view of a day: null for a pending one, so it 404s and drops out
 *  of every list exactly like a day that was never generated. */
export async function readDigest(date: string): Promise<Digest | null> {
  const digest = await readDigestFile(date);
  return digest && !isPending(digest) ? digest : null;
}

/** Every date the site shows, newest first — pending days left out. */
export async function listDates(): Promise<string[]> {
  const dates = await listDigestFiles();
  const pending = await Promise.all(dates.map(pendingOnDisk));
  return dates.filter((_, i) => !pending[i]);
}

/** The most recent digest the site shows — what `/` falls back to before the
 *  first run of the day has happened, or while its takes are still pending. */
export async function readLatest(): Promise<Digest | null> {
  const [newest] = await listDates();
  return newest ? readDigest(newest) : null;
}

/**
 * One article by date and id PREFIX, plus the digest it came from.
 *
 * Prefix rather than exact match so an old full-length link keeps working after
 * links got shortened — `startsWith` accepts both.
 */
export async function readArticle(
  date: string,
  idPrefix: string,
): Promise<{ digest: Digest; article: PublishedArticle } | null> {
  if (!/^[0-9a-f]{4,40}$/.test(idPrefix)) return null;
  const digest = await readDigest(date);
  // Published only: this is what the poster route resolves, and an article with
  // no take has no poster to draw either.
  const article = digest
    ? shownArticles(digest).find((a) => a.id.startsWith(idPrefix))
    : undefined;
  return digest && article ? { digest, article } : null;
}

/**
 * One article by the last segment of its URL, which is now `<slug>-<id>`.
 *
 * TWO LOOKUPS, IN THIS ORDER, and the order is the whole correctness argument.
 *
 * The exact slug match comes first because it cannot be fooled. `idFromSlug` can
 * be: hex digits are also letters, so a headline ending in a word spelled from
 * `a-f` would hand back an id that names nothing, and falling through to it first
 * would 404 a URL this site itself generated.
 *
 * The id match is second, and it is what makes every link ever shared keep
 * working — the eight-character URLs from before slugs existed, a link whose
 * headline has since been edited, a URL someone retyped without the words. It
 * also reports whether the segment it was handed is the canonical one, so the
 * page can 308 to the right URL instead of serving the same article at two
 * addresses. That flag is the reason this returns a shape rather than an article.
 */
export async function readArticleBySlug(
  date: string,
  segment: string,
): Promise<{
  digest: Digest;
  article: PublishedArticle;
  canonical: boolean;
} | null> {
  const digest = await readDigest(date);
  if (!digest) return null;

  // `shownArticles`, not `digest.articles`: an article with no take has no page,
  // and resolving a slug to one would render a headline over an empty card.
  const shown = shownArticles(digest);

  const exact = shown.find((a) => articleSlug(a) === segment);
  if (exact) return { digest, article: exact, canonical: true };

  const id = idFromSlug(segment);
  if (!id) return null;
  const byId = shown.find((a) => a.id.startsWith(id));
  return byId ? { digest, article: byId, canonical: false } : null;
}

/** One published take, with the day it ran. */
/**
 * Was this URL segment an article this day once published and has since dropped?
 *
 * THE LAST QUESTION ASKED BEFORE A 404. `readArticleBySlug` returning null used
 * to mean "no such page, and there never was one", and for a site whose day files
 * are rewritten in place that was never true — see `retired` on `Digest`. This is
 * how the article page tells "never existed" apart from "existed, and we lost it".
 *
 * MATCHED BY ID, NOT BY SLUG, and by the same two-step `readArticleBySlug` uses:
 * a full-slug hit first, then the id at the end of the segment. An old link
 * carries whatever headline was current the day it was shared, so the slug half
 * of it is not something to match on — but trying it first costs nothing and
 * catches an entry whose id was recorded oddly.
 *
 * `startsWith`, because the URL carries only the first `SHARE_ID_CHARS` of the id
 * while the list stores it whole — the same comparison `readArticleBySlug` makes.
 */
export function retiredMatch(
  digest: Digest,
  segment: string,
): RetiredArticle | null {
  const retired = digest.retired ?? [];
  if (!retired.length) return null;

  const bySlug = retired.find((entry) => entry.slug === segment);
  if (bySlug) return bySlug;

  const id = idFromSlug(segment);
  if (!id) return null;
  return retired.find((entry) => entry.id.startsWith(id)) ?? null;
}

/**
 * The retired list a newly built digest should carry: what was already retired,
 * plus whatever this write is about to drop, minus anything that came back.
 *
 * COMPUTED AT WRITE TIME FROM THE FILE ON DISK, which is the only place the
 * previous published set exists. The job that builds a digest works from a fresh
 * fetch and has no memory of yesterday's write, so it cannot know what it is
 * removing — the diff has to happen against what is already there.
 *
 * AN ID THAT COMES BACK IS UNRETIRED. A source that 404s for one run and recovers
 * on the next would otherwise leave a permanent gravestone for an article that is
 * once again on the page, and the article page would redirect away from a URL it
 * can serve. The tombstone is for what is gone, and it has to be able to stop
 * being true.
 */
export function retiredFor(
  previous: Digest | null,
  next: Digest,
): RetiredArticle[] {
  // `rank > 0` counts as live too: a chosen article still waiting for its take
  // (the scheduled run writes none — see `isPending`) keeps its URL.
  const live = new Set(
    next.articles
      .filter((article) => article.summary !== undefined || article.rank > 0)
      .map((article) => article.id),
  );

  const graves = new Map<string, RetiredArticle>();
  for (const entry of previous?.retired ?? []) graves.set(entry.id, entry);
  for (const article of previous ? shownArticles(previous) : []) {
    graves.set(article.id, { id: article.id, slug: articleSlug(article) });
  }

  return [...graves.values()].filter((entry) => !live.has(entry.id));
}

export interface SourceArticle {
  date: string;
  article: PublishedArticle;
}

/**
 * The whole published archive, indexed three ways from ONE walk.
 *
 * IT USED TO BE `bySource` ALONE, and the note below `articlesBySource` spent a
 * paragraph on why that one map is built by opening every digest on disk. Topic
 * pages ask the same question keyed by `category` and the related-articles block
 * on every article page asks it keyed by both — so the choice was a second cached
 * walk beside the first or one walk answering all of them. A second walk is not
 * merely the same cost twice: the two caches expire independently, so a topic
 * page and a source page could disagree about which articles exist, and the
 * disagreement would only show up in whichever one happened to be colder.
 *
 * `all` IS FLAT AND NEWEST-FIRST, which is what `related.ts` scores over. It
 * holds the same objects the two maps do rather than copies, so this is three
 * views of one list and not three lists.
 */
export interface ArchiveIndex {
  /** Keyed by `Source.id`. */
  bySource: Map<string, SourceArticle[]>;
  /** Keyed by the raw `Article.category` — see `articlesByTopic` in lib/topics
   *  for why the key is not normalised through `categoryOf` on the way in. */
  byTopic: Map<string, SourceArticle[]>;
  /** Every published take, newest day first, ranked within a day. */
  all: SourceArticle[];
}

let archiveCache: {
  key: string;
  at: number;
  value: ArchiveIndex;
} | null = null;

/** How long the index may be trusted without re-reading the archive. See the
 *  TTL paragraph on `archiveIndex` below for what the ten minutes are for. */
const ARCHIVE_INDEX_TTL_MS = 10 * 60_000;

/**
 * Every published take, indexed by source, by topic, and flat. See `ArchiveIndex`.
 *
 * ONE WALK FOR EVERY CALLER. `/s` needs a count per source, `/s/<id>` needs one
 * source's whole run, `/topic/<id>` needs one topic's, the related block on an
 * article page needs both, and the sitemap needs to know which of each clear
 * their threshold. Those are the same question asked several ways, and asking it
 * several times would be several passes over the archive that could disagree
 * about where the line falls.
 *
 * IT READS EVERY DIGEST, and there is no index to read instead — that is the
 * deliberate absence at the top of this file, and the reason a source page cannot
 * be assembled cheaply: `sourceId` lives inside each article, so the only way to
 * know which days mention a blog is to open all of them. The sitemap already pays
 * exactly this cost for exactly this reason.
 *
 * IT CANNOT BE ANSWERED BY ISR, and that is worth writing down because it was
 * the obvious plan and it does not work here. `app/sitemap.ts` pays this same
 * cost behind `revalidate = 3600`; a PAGE cannot, because the root layout reads
 * `headers()` to get the language the proxy resolved (see the note in
 * app/layout.tsx), and a dynamic API in a layout makes every route beneath it
 * dynamic. Every `[lang]` page is `force-dynamic` for that reason, so a source
 * page would walk the whole archive on every single request, crawler included.
 *
 * HENCE THE CACHE ABOVE rather than a smarter query. The archive is append-only
 * in practice — a digest is written on its day and not edited — so the pair
 * (how many days, which is newest) identifies the content of the whole run, and
 * that pair costs one directory walk to check against a hundred file reads to
 * rebuild.
 *
 * THE TTL IS FOR THE ONE CASE THAT PAIR MISSES: `backfill-summary` rewrites
 * archived digests in place, changing neither the count nor the newest date. It
 * is a rare manual job, and ten minutes of a stale index after it is a smaller
 * problem than an invalidation scheme that has to know about it.

 * Sequential, not `Promise.all`: this is a hundred small reads off local disk on a
 * request no reader is waiting behind, and fanning them out all at once is how a
 * growing archive turns one page render into an EMFILE.
 */
export async function archiveIndex(): Promise<ArchiveIndex> {
  const dates = await listDates();
  const key = `${dates.length}:${dates[0] ?? ""}`;
  if (
    archiveCache &&
    archiveCache.key === key &&
    Date.now() - archiveCache.at < ARCHIVE_INDEX_TTL_MS
  ) {
    return archiveCache.value;
  }

  const bySource = new Map<string, SourceArticle[]>();
  const byTopic = new Map<string, SourceArticle[]>();
  const all: SourceArticle[] = [];

  /** Append to one of the maps, creating the run on first sight. */
  const push = (
    index: Map<string, SourceArticle[]>,
    at: string,
    entry: SourceArticle,
  ) => {
    const run = index.get(at);
    if (run) run.push(entry);
    else index.set(at, [entry]);
  };

  for (const date of dates) {
    const digest = await readDigest(date);
    if (!digest) continue;
    // Published only, the same filter the sitemap and every renderer use: an
    // article with no take has no page to link to and nothing to show in a row.
    for (const article of shownArticles(digest)) {
      // ONE OBJECT IN ALL THREE. The maps are views of `all`, so nothing here
      // can drift between them and the memory cost is one entry per article.
      const entry: SourceArticle = { date, article };
      all.push(entry);
      push(bySource, article.sourceId, entry);
      push(byTopic, article.category, entry);
    }
  }

  const value: ArchiveIndex = { bySource, byTopic, all };
  archiveCache = { key, at: Date.now(), value };
  return value;
}

/**
 * Every published take, grouped by the blog it was written about.
 *
 * A THIN VIEW OF `archiveIndex` above, kept as its own name because three
 * callers read it and "the takes for this blog" is a question worth having a
 * word for. It is not a second walk: the index is built once and cached.
 */
export async function articlesBySource(): Promise<Map<string, SourceArticle[]>> {
  return (await archiveIndex()).bySource;
}

/**
 * Every article the scorer has ever answered for — published AND turned down,
 * across both shapes of digest file.
 *
 * THE ONLY READER THAT WANTS THE REJECTIONS. Everything on the reader's side of
 * this app goes through `shownArticles`, which is the rule "no take means it was
 * not published" stated once. `/admin` is the exception the rejections exist for:
 * `Digest.articles` keeps them, and `RejectedArticle` is still declared, so that
 * a run can be audited after the fact — "why is that post missing" — and that
 * audit is the page this feeds.
 *
 * TWO SHAPES, UNIONED HERE. Digests from 2026-08-26 on hold one merged list; the
 * six days before that split it into `articles` (published only) plus `rejected`.
 * Reading only the merged field would silently drop 58 turned-down articles from
 * those days and make the early archive look like a scorer that rejected nothing.
 *
 * NOT CACHED, unlike `articlesBySource` next door, and that is the difference in
 * who asks. That one is on `/s`, which crawlers hit; this one is behind a
 * password with one reader, so a full walk per render is a cost nobody is
 * waiting behind — and a stale statistic on a tuning page is worse than a slow
 * one, because the whole point is to see what this morning's run did.
 */
export async function allScored(): Promise<ScoredEntry[]> {
  const entries: ScoredEntry[] = [];

  // Unfiltered: the admin views count a pending day's scores like any other.
  for (const date of await listDigestFiles()) {
    const digest = await readDigestFile(date);
    if (!digest) continue;

    for (const article of digest.articles) {
      entries.push({
        date,
        title: article.title,
        // Present on the published ones and on nothing else — see `titleZh` on
        // ScoredEntry for why that is the summarise pass and not a data gap.
        titleZh: article.titleZh,
        url: article.url,
        sourceId: article.sourceId,
        score: article.score,
        modelScore: article.modelScore,
        scoredBy: article.scoredBy,
        review: article.review,
        // The one field that says whether it ran. Read, never recomputed: this
        // day was published under whatever the rules were that morning.
        published: article.summary !== undefined,
        publishedAt: article.publishedAt,
        category: article.category,
      });
    }

    /**
     * The legacy list. `RejectedArticle` carries four fields and no `id`,
     * `category` or `publishedAt` — see the type — so those come back undefined
     * and the statistics that need them say so rather than inventing a value.
     */
    for (const rejected of digest.rejected ?? []) {
      entries.push({
        date,
        title: rejected.title,
        url: rejected.url,
        sourceId: rejected.sourceId,
        score: rejected.score,
        modelScore: rejected.modelScore,
        scoredBy: rejected.scoredBy,
        review: rejected.review,
        published: false,
      });
    }
  }

  return entries;
}
