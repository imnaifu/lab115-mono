import { notFound } from "next/navigation";
import { Blocks } from "@/components/Blocks";
import { Doodles } from "@/components/Doodles";
import { LogoMark, WORDMARK } from "@/components/Logo";
import { Products } from "@/components/Products";
import { PRODUCTS } from "@/data/products";
import { strings } from "@/lib/i18n";
import { href, isLang, LANGS } from "@/lib/lang";
import { SITE } from "@/lib/config";
import { JsonLd, organization, website } from "@/lib/seo";

/**
 * The complete set of languages, so `/` and `/zh` are the only paths that
 * resolve. They still render per request rather than at build time — the root
 * layout reads the `x-lang` header, and `headers()` makes the whole tree
 * dynamic. That is the price of one `<html lang>` for a bilingual site, and
 * apps/daily pays it the same way.
 *
 * The two pages carry the same thing in two languages, and each keeps its own
 * title, description and `<html lang>`; keeping both URLs alive means nothing
 * already indexed or linked starts returning 404.
 */
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

/** Anything outside `/` and `/zh` is not a page here. */
export const dynamicParams = false;

export default async function HomePage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();

  const text = strings(lang);

  return (
    <>
      {/**
       * WHO PUBLISHES THIS. See the note at the top of lib/seo.tsx.
       *
       * The ORGANIZATION is the brand, which owns properties on other domains;
       * the WEBSITE is this domain in this language; the PAGE is what a reader is
       * looking at. The page shows the products again, below the first screen,
       * so they are its `mainEntity` again — a plain list of names and
       * addresses, in the order the panels appear, and no more than the page
       * itself says. They are also the organization's `sameAs`.
       */}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            organization(),
            website(lang),
            {
              "@type": "WebPage",
              "@id": `${SITE}${href(lang, "/")}#page`,
              url: `${SITE}${href(lang, "/")}`,
              name: `${text.brand} — ${text.tagline}`,
              description: text.metaDescription,
              inLanguage: lang === "zh" ? "zh-CN" : "en-US",
              isPartOf: { "@id": `${SITE}${href(lang, "/")}#site` },
              publisher: { "@id": `${SITE}/#org` },
              mainEntity: {
                "@type": "ItemList",
                itemListElement: PRODUCTS.map((product, index) => ({
                  "@type": "ListItem",
                  position: index + 1,
                  name: product.name[lang],
                  url: product.link[lang],
                })),
              },
            },
          ],
        }}
      />

      {/* Where script never runs, nothing would ever un-hide the products —
          see components/Reveal.tsx. */}
      <noscript>
        <style>{".reveal{opacity:1!important;translate:none!important}"}</style>
      </noscript>

      <main className="bg-paper">
        {/* The first screen, exactly one screen tall: the mark, the wordmark and
            one line about the lab, among the blocks and doodles. Those fill the
            screen; the text is set at ordinary sizes and only its position
            follows the viewport, with `portrait:` moving it for a phone held
            upright. In landscape it stops at the middle, short of the blocks on
            the right. The products follow below it, one panel each. */}
        <section className="relative h-dvh overflow-hidden">
          <Blocks />
          <Doodles />

          <div className="absolute right-[50%] bottom-[13%] left-[7%] max-w-md portrait:right-[8%] portrait:bottom-[9%] portrait:left-[8%]">
            <h1 className="flex flex-col items-start gap-3">
              <LogoMark className="size-12" />
              <span className="font-display text-[32px] leading-[0.9] font-extrabold tracking-[-0.01em] text-ink">
                {WORDMARK}
              </span>
            </h1>
            <p className="mt-4 text-[17px] leading-[26px] font-bold text-ink">
              {text.tagline}
            </p>
            <p className="mt-1 text-[15px] leading-[26px] text-ink-muted">
              {text.intro}
            </p>
          </div>

          {/* The one sign that there is more below a screen that looks
              complete. Centred at the foot, in the white between the lockup and
              the blocks; in portrait the lockup spans the width, so it moves to
              the right-hand corner beside it. */}
          <a
            href="#products"
            aria-label={text.scrollHint}
            className="absolute bottom-[3%] left-1/2 grid size-11 -translate-x-1/2 place-items-center rounded-full border-2 border-ink bg-paper motion-safe:animate-bounce portrait:right-[8%] portrait:bottom-[9%] portrait:left-auto portrait:translate-x-0"
          >
            <svg
              viewBox="0 0 24 24"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="size-5 fill-none stroke-ink"
              aria-hidden="true"
            >
              <path d="M12 5v14M6 13l6 6 6-6" />
            </svg>
          </a>
        </section>

        <Products lang={lang} />
      </main>
    </>
  );
}
