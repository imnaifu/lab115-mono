import { Reveal } from "@/components/Reveal";
import { PRODUCTS } from "@/data/products";
import { strings } from "@/lib/i18n";
import type { Lang } from "@/lib/lang";

/**
 * A product's address as this page links to it. The tag is for the product
 * sites' own stats, to tell which visits this page sent; `product.link` stays
 * bare because the structured data names it too.
 */
function tagged(link: string): string {
  return `${link}?utm_source=lab115.com&utm_medium=website&utm_campaign=products`;
}

/**
 * What the lab has made, below the first screen: one panel per product, each
 * about a screen tall so they come past one at a time as the reader scrolls,
 * and each fading in as it arrives (components/Reveal.tsx).
 *
 * A panel is a Sokosoko block — a big rounded pastel slab, the same height for
 * every product in landscape whatever shape its picture is — holding the name,
 * one sentence, a button and a picture. Text and picture sit side by side in
 * landscape and swap sides from one panel to the next; `portrait:` stacks them,
 * text first, so a phone reads the name before the picture.
 */
export function Products({ lang }: { lang: Lang }) {
  const text = strings(lang);

  return (
    <div id="products">
      {PRODUCTS.map((product, index) => (
        <section
          key={product.id}
          aria-labelledby={`product-${product.id}`}
          className="flex min-h-dvh items-center px-[7%] py-[6dvh] portrait:px-[5%]"
        >
          <div
            className={`grid min-h-[72dvh] w-full grid-cols-2 items-center gap-[5%] rounded-[4vmin] p-[5%] portrait:min-h-0 portrait:grid-cols-1 portrait:gap-8 portrait:p-[7%] ${product.fill}`}
          >
            <Reveal className={index % 2 === 1 ? "order-2 portrait:order-none" : ""}>
              <p className="font-display text-[15px] font-extrabold text-ink-muted">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h2
                id={`product-${product.id}`}
                className="mt-2 font-display text-[clamp(30px,3.6vw,52px)] leading-[1.1] font-extrabold tracking-[-0.01em] text-ink"
              >
                {product.name[lang]}
              </h2>
              <p className="mt-4 max-w-md text-[17px] leading-[28px] text-ink">
                {text.productBlurb[product.id]}
              </p>
              <a
                href={tagged(product.link[lang])}
                className="mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-ink px-6 text-[15px] font-bold text-paper outline-offset-4 transition-transform hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-ink"
              >
                {text.productCta[product.id]}
                <span aria-hidden="true">→</span>
              </a>
            </Reveal>

            {/* The picture trails the text by a beat. It says nothing the name
                and sentence beside it do not, so it is decoration to a screen
                reader. */}
            <Reveal delay={150}>
              <img
                src={product.image[lang]}
                width={product.imageWidth}
                height={product.imageHeight}
                alt=""
                loading="lazy"
                decoding="async"
                className={`mx-auto h-auto max-h-[58dvh] w-auto max-w-full rounded-[2vmin] ${
                  product.framed ? "border-2 border-ink" : ""
                }`}
              />
            </Reveal>
          </div>
        </section>
      ))}
    </div>
  );
}
