import type { Lang } from "@/lib/lang";

export type Product = {
  id: "daily" | "rednote-exporter" | "survivors";
  /** Product name, as the product's own site writes it in each language. */
  name: Record<Lang, string>;
  /**
   * Where it lives. THE one place to edit when a product moves or launches.
   * This is the language-neutral address, the one `sameAs` names.
   */
  url: string;
  /** Where the page's button goes: the product's own page in that language. */
  link: Record<Lang, string>;
  /** A picture of the product, under /public/products. */
  image: Record<Lang, string>;
  /** The picture's pixel size, so the page reserves its space before it loads. */
  imageWidth: number;
  imageHeight: number;
  /**
   * Whether the picture needs a rounded frame drawn around it. A screenshot of
   * a page does; a drawing on a transparent ground, or one that already carries
   * its own window, does not.
   */
  framed: boolean;
  /** The pastel its panel is filled with — a Sokosoko fill from index.css. */
  fill: string;
};

/**
 * What the lab has shipped, in the order the page shows them.
 *
 * Two readers: the page, which gives each one a panel below the first screen
 * (components/Products.tsx), and the `Organization`'s `sameAs` in lib/seo.tsx,
 * which tells a crawler these properties belong to the same brand as this
 * domain. The sentence under each name is copy, so it lives in lib/i18n.ts.
 */
export const PRODUCTS: Product[] = [
  {
    id: "daily",
    name: { en: "Daily Picks", zh: "每日严选" },
    url: "https://daily.lab115.com",
    // daily is Chinese-first: `/` is Chinese there and English is `/en`.
    link: { en: "https://daily.lab115.com/en", zh: "https://daily.lab115.com" },
    image: { en: "/products/daily-en.webp", zh: "/products/daily-zh.webp" },
    imageWidth: 1280,
    imageHeight: 860,
    framed: true,
    fill: "bg-fill-yellow",
  },
  {
    id: "rednote-exporter",
    name: { en: "RedNote Exporter", zh: "RedNote Exporter" },
    url: "https://rednote.lab115.com",
    link: { en: "https://rednote.lab115.com", zh: "https://rednote.lab115.com/zh/" },
    image: { en: "/products/rednote-en.webp", zh: "/products/rednote-zh.webp" },
    imageWidth: 712,
    imageHeight: 745,
    framed: false,
    fill: "bg-fill-pink",
  },
  {
    id: "survivors",
    name: { en: "Tech Survivors", zh: "大厂幸存者" },
    url: "https://survivors.lab115.com",
    // The game picks its own language, so both go to the same address.
    link: { en: "https://survivors.lab115.com", zh: "https://survivors.lab115.com" },
    image: { en: "/products/survivors.webp", zh: "/products/survivors.webp" },
    imageWidth: 1800,
    imageHeight: 740,
    framed: false,
    fill: "bg-fill-sky",
  },
];
