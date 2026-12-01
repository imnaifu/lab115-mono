import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { PageShell } from "@/components/PageShell";
import { SubscribeDialog } from "@/components/SubscribeDialog";
import { Footer, HEADING, PAD, SECTION } from "@/components/Shell";
import { MAIL_TOP_N, SITE } from "@/lib/config";
import { strings } from "@/lib/i18n";
import { signupOpen } from "@/lib/mail/resend";
import { DEFAULT_LANG, href, isLang } from "@/lib/lang";
import { dayPath, EXTENSION_PATH, EXTENSION_STORE_URL } from "@/lib/links";
import { JsonLd, publisher, website } from "@/lib/seo";
import { listDates } from "@/lib/store";

// Read from the git clone on every request — the cron rewrites those files
// underneath a long-running server, so nothing here may be cached at build time.
export const dynamic = "force-dynamic";

/** The hover system — see the note on these in components/ArticleCards. */
const ACTION_TEXT =
  " transition duration-150 ease-out hover:opacity-70 active:opacity-55";

/**
 * The hero heading with its second half under the highlighter — the design
 * system's cover marks the phrase after the comma (「理解更大的世界」).
 *
 * SPLIT AT THE LAST COMMA rather than marked up in lib/i18n, so the strings
 * stay plain text for the places that read them as text (the page title, the
 * JSON-LD). A heading with no comma is drawn whole and unmarked.
 *
 * `box-decoration-clone` so a phrase that wraps gets the stroke on each line
 * rather than one stroke broken across the wrap.
 */
function HighlightTail({ text }: { text: string }) {
  const comma = Math.max(text.lastIndexOf("，"), text.lastIndexOf(", "));
  if (comma < 0) return <>{text}</>;
  const cut = text[comma] === "，" ? comma + 1 : comma + 2;
  return (
    <>
      {text.slice(0, cut)}
      <mark className="box-decoration-clone bg-transparent bg-[linear-gradient(transparent_62%,var(--color-highlight)_62%)] px-0.5 text-inherit">
        {text.slice(cut)}
      </mark>
    </>
  );
}

/** The arrow on the hero's primary pill — the design system's line icon. */
function ArrowIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4 flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/* `FRONT_POSTS` LIVED HERE — how many of the newest edition's pieces the list
   under the hero ran to (five, last). It went with that list: the front page
   names no pieces now, so there is nothing left for it to count. */

/** A tick for each of the extension block's selling points. */
function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="mt-1 size-4 flex-none text-brand-deep"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

/* `POSTS_PER_DAY` LIVED HERE and is gone with the seven-day list it capped. It
   existed because without it `FRONT_POSTS` was filled entirely by the newest
   digest — fifteen rows all stamped one date, and no way to reach days two
   through seven. The front page does not span days at all now, so there is
   nothing left to ration. `/archive` is the page that spans them. */

/**
 * THE FRONT PAGE IS ONE TEASER FOR THE NEWEST EDITION, then the recent pieces.
 *
 * IT HAS BEEN THREE OTHER THINGS. It rendered the newest digest IN FULL for most
 * of this site's life, which made it a byte-for-byte twin of that day's
 * permalink — Google clustered the two, picked one, and Search Console reported
 * the other as a duplicate whose canonical it had overridden. It became a pure
 * directory of DAYS, which fixed that and cost the page any sense of what was
 * actually published this morning. Then a teaser above a list of days, which put
 * a table of contents under a headline.
 *
 * THIS IS THE ORDINARY WEBLOG INDEX, and it is what the others were circling: the
 * day's photograph, the lead piece's headline and its one-sentence claim, a way
 * in, and then the recent pieces by name. It says what today holds without being
 * a copy of the page that holds it — ONE article of the fifteen with no prose
 * under it, against a day page carrying every headline and its claim.
 *
 * THE LIST NAMES PIECES, NOT DAYS, and that costs the day pages nothing: every
 * one of them is in the sitemap, and every article page's breadcrumb links back
 * to the day it ran on. What changed is which of the two a reader is offered
 * first, and a headline is the one they can decide about.
 *
 * AND NOW IT NAMES NO PIECES AT ALL. The list under the hero is gone and the
 * block in its place sells the Chrome extension (apps/daily-ext): the page is the
 * site's claim, the way into today (the hero's button) and the way to get today
 * delivered (the subscribe sheet, and the extension). The day page is where the
 * pieces are, and it is one press away.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const pageLang = isLang(lang) ? lang : DEFAULT_LANG;
  const t = strings(pageLang);

  /**
   * Only the description. NOT `openGraph` — Next merges metadata per top-level
   * field, so declaring one here would replace the layout's entire object rather
   * than extend it, and the layout's is already right for this URL: it is the home
   * page it was written for. The canonical and the hreflang set come from there too.
   */
  /* THE TAGLINE, NOT THE LEAD PIECE'S HEADLINE. The headline was here while the
     page led with that piece — a snippet should say what is on the page — and
     the page no longer shows any piece at all, so a headline here would describe
     a page that does not exist, the same mistake "the last 7 days" was before it. */
  return { description: t.tagline };
}

export default async function Home({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  // `[lang]` matches any first segment, so an unknown one has to 404 rather
  // than render the site in a language that does not exist.
  if (!isLang(lang)) notFound();
  const t = strings(lang);

  const dates = await listDates();
  const latest = dates[0];

  /**
   * NO DIGEST IS OPENED HERE ANY MORE — the list of dates is the whole of what
   * this page reads.
   *
   * It opened `FRONT_DAYS` digests once, for a seven-day run of headlines, and
   * then one, for the newest edition's top five. Both lists are gone; the hero's
   * button needs only the newest date, and that is the first entry of `dates`.
   */

  const home = `${SITE}${href(lang, "/")}`;

  return (
    <PageShell lang={lang} path="/">
      {/**
       * The site, and nothing else.
       *
       * `mainEntity` WAS THE LEAD ARTICLE while the page showed one, and it is
       * gone with it: structured data describing something the page does not
       * show is the kind of mismatch a crawler is entitled to distrust, and the
       * page no longer renders any piece. The day page describes its own.
       */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            website(lang, t.brand, t.tagline),
            {
              "@type": "CollectionPage",
              "@id": home,
              url: home,
              name: t.brand,
              description: t.tagline,
              inLanguage: lang === "zh" ? "zh-CN" : "en-US",
              isPartOf: { "@id": `${home}#site` },
              publisher: publisher(t.brand),
              ...(dates.length
                ? {
                    datePublished: dates[dates.length - 1],
                    dateModified: dates[0],
                  }
                : {}),
            },
          ],
        }}
      />

      {/**
       * ONE COLUMN, HAIRLINES INSTEAD OF CARDS.
       *
       * Every block here used to be its own raised panel — a card for the teaser,
       * a card for the photo, a bordered box per row — which on a page this short
       * is more chrome than content: three surfaces, three shadows and three sets
       * of padding to say two things. A weblog index is a column of text with
       * rules across it, and the rules do the same work for a fraction of the ink.
       *
       * `divide-y` rather than a border on each child, so the page's own top and
       * bottom edges stay clean and no two sections can disagree about which of
       * them owns the line between them.
       */}
      {/**
       * THE HERO BAND — the site's standing claim, on the design system's cover:
       * a cream band with a few pastel discs and the yellow, the second half of
       * the heading under the highlighter.
       *
       * IT WAS A FIXED PHOTOGRAPH (`public/hero.webp`) under a dark scrim, and
       * before that, for one commit, the day's Wikimedia picture. The argument
       * that retired the Wikimedia picture still holds — a front page's
       * masthead should say what the PUBLICATION is, the same every visit — and
       * this band says it the way lab115.com does, in flat colour rather than a
       * picture. The photograph went with the Sokosoko restyle.
       *
       * THE WIKIMEDIA PICTURE OF THE DAY APPEARS NOWHERE, as it has not since
       * that commit. The pipeline still fetches one every morning and still
       * stores it — see `DailyPhoto` in lib/types and `dailyPhoto` in lib/photo
       * — so nothing is lost from the archive and `PhotoCard` is intact in
       * components/Photo. Putting it back is one element on whichever page
       * wants it, and its CC BY-SA credit line has to come back with it.
       *
       * THE DISCS ARE DECORATION — `aria-hidden`, and they keep their light
       * pastel in the dark, as every illustration fill does; they are toned
       * down there so they do not outshine the heading.
       */}
      <section className={`pt-4 ${PAD}`}>
        <div className="relative overflow-hidden rounded-panel bg-page-deep">
          <span
            aria-hidden
            className="absolute -top-16 -left-20 size-64 rounded-full bg-fill-mint opacity-60 dark:opacity-20"
          />
          <span
            aria-hidden
            className="absolute -right-10 -bottom-20 size-52 rounded-full bg-fill-sky opacity-60 dark:opacity-20"
          />
          <span
            aria-hidden
            className="absolute top-5 right-5 size-8 rounded-full bg-brand sm:top-8 sm:right-[10%] sm:size-12"
          />

          <div className="relative flex min-h-[260px] flex-col items-center justify-center px-6 py-12 text-center sm:min-h-[320px] sm:px-8 sm:py-16">
            <h1 className="max-w-xl font-display text-3xl leading-tight font-extrabold text-pretty text-ink sm:text-4xl">
              <HighlightTail text={t.homeHeading(MAIL_TOP_N)} />
            </h1>
            <p className="mt-3 max-w-md text-base leading-relaxed font-normal text-pretty text-ink-soft">
              {t.dayLead}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {latest ? (
                <a
                  /* `text-ink-fixed`, NOT `text-ink`: the yellow is the same in
                     both themes and `ink` inverts — in dark mode the label would
                     go near-white on the yellow and vanish. See the token in
                     index.css. */
                  className="flex items-center gap-1.5 rounded-button bg-brand px-5 py-2.5 text-sm font-bold text-ink-fixed transition duration-150 ease-out hover:bg-brand-deep active:bg-brand-deep"
                  href={href(lang, dayPath(latest))}
                  data-track="day_open"
                  data-track-from="home"
                >
                  {t.homeSeeToday}
                  <ArrowIcon />
                </a>
              ) : null}
              {/* The subscribe control reuses the one sheet the whole site has —
                  see `SubscribeVariant`. `hero` is its third trigger; without
                  `onPhoto` it draws as the outlined secondary pill. */}
              {signupOpen() ? (
                <SubscribeDialog lang={lang} variant="hero" picks={MAIL_TOP_N} />
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/**
       * THE CHROME EXTENSION (apps/daily-ext) — where 「今日精选」 used to be.
       *
       * THAT LIST IS GONE: it showed the top five of the newest edition, and the
       * front page names no pieces now (see the note on `generateMetadata`). The
       * day page keeps its inbound link — the hero's 「查看今日文章」 still goes
       * there.
       *
       * TEXT LEFT, PANEL RIGHT; stacked on a phone, text first. The extension is
       * desktop-only, which the small print under the buttons says rather than
       * the block hiding itself: a phone reader may still want to know it exists.
       *
       * THE PICTURE IS THE STORE'S OWN SCREENSHOT (apps/daily-ext/branding/shots),
       * cropped to the first two cards — titles and claims are grey placeholder
       * bars there, so this block cannot go stale when the day changes. One file
       * per language and theme, switched with `dark:` the way the masthead's mark
       * is; `loading="lazy"` so the hidden one is never fetched. The frame around
       * it stands in for Chrome's side-panel header, drawn in the extension's
       * colours: the site's light values, and in the dark the extension's grey
       * rather than the site's blue (see the note on the frame).
       */}
      <section className={`${SECTION} ${PAD}`}>
        <div className="grid items-center gap-8 rounded-panel bg-page-deep px-6 py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10 sm:px-10 sm:py-10">
          <div>
            <h2 className="text-xl sm:text-2xl">
              <span className={`${HEADING} inline-block`}>{t.homeExtTitle}</span>
            </h2>
            <ul className="mt-5 flex flex-col gap-2.5">
              {t.homeExtPoints.map((point) => (
                <li
                  className="flex gap-2.5 text-base leading-relaxed font-normal text-ink-mid"
                  key={point}
                >
                  <CheckIcon />
                  {/* `text-pretty` so a point that wraps does not leave one
                      character alone on its last line. */}
                  <span className="text-pretty">{point}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
              <a
                /* `text-ink-fixed` on the yellow, as on the hero's pill. */
                className="flex items-center gap-1.5 rounded-button bg-brand px-5 py-2.5 text-sm font-bold text-ink-fixed transition duration-150 ease-out hover:bg-brand-deep active:bg-brand-deep"
                href={EXTENSION_STORE_URL}
                target="_blank"
                rel="noopener"
                data-track="ext_install"
                data-track-from="home"
              >
                {t.homeExtInstall}
                <ArrowIcon />
              </a>
              <a
                className={`text-sm font-bold text-link${ACTION_TEXT}`}
                href={href(lang, EXTENSION_PATH)}
              >
                {t.homeExtMore} →
              </a>
            </div>
            <p className="mt-3 text-xs font-normal text-ink-soft">
              {t.homeExtNote}
            </p>
          </div>

          {/* The dark side hard-codes the extension's own surface and line
              (apps/daily-ext's sidepanel --page / --line): the site's dark ground
              went blue and the extension's did not, and the screenshot inside
              this frame is the extension's. */}
          <figure className="mx-auto w-[250px] overflow-hidden rounded-card border border-line bg-page shadow-sm sm:w-[270px] dark:border-[#363c48] dark:bg-[#1c1f26]">
            <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5 dark:border-[#363c48]">
              <img src="/mark.svg" alt="" width={18} height={18} className="size-[18px] dark:hidden" />
              <img
                src="/mark-cream.svg"
                alt=""
                width={18}
                height={18}
                className="hidden size-[18px] dark:block"
              />
              <span className="text-xs font-bold text-ink">{t.brand}</span>
            </div>
            <img
              src={`/ext-panel-${lang}.webp`}
              alt={t.homeExtShotAlt}
              width={600}
              height={584}
              loading="lazy"
              className="block h-auto w-full dark:hidden"
            />
            <img
              src={`/ext-panel-${lang}-dark.webp`}
              alt={t.homeExtShotAlt}
              width={600}
              height={584}
              loading="lazy"
              className="hidden h-auto w-full dark:block"
            />
          </figure>
        </div>
      </section>

      <Footer
        year={dates[0]?.slice(0, 4) ?? String(new Date().getUTCFullYear())}
        lang={lang}
      />
    </PageShell>
  );
}
