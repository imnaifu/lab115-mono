import type { Product } from "@/data/products";
import type { Lang } from "@/lib/lang";

/**
 * Every word the site says, per language.
 *
 * The first screen shows only the tagline and the intro, under the wordmark; the
 * wordmark is the same in both languages and lives in components/Logo.tsx.
 * Below it each product gets a panel with one sentence and a button. Product
 * names and addresses are not copy — they live in data/products.ts.
 */
export type Strings = {
  /** Used in <title>, Open Graph and structured data. */
  brand: string;
  /** In <title>, and on the page under the wordmark. */
  tagline: string;
  /** The one sentence on the page under the tagline. */
  intro: string;
  metaDescription: string;
  /** What the arrow at the foot of the first screen is called, for a screen reader. */
  scrollHint: string;
  /** One sentence per product, under its name. */
  productBlurb: Record<Product["id"], string>;
  /** The button on each product's panel. */
  productCta: Record<Product["id"], string>;
};

const zh: Strings = {
  brand: "LAB115",
  tagline: "AI 产品实验室",
  intro: "做一些好玩的小东西",
  metaDescription:
    "LAB115 是一个独立的 AI 产品实验室。我们把大模型用在具体的小问题上，每个想法都做成真的能每天用的产品。",
  scrollHint: "看看我们做了什么",
  productBlurb: {
    daily: "每天早上替你读几十个博客和杂志，只留下值得聊的几篇",
    "rednote-exporter": "一键下载小红书笔记的图片和视频，笔记列表导出 CSV",
    survivors: "躲开 Bug、会议和 Deadline，撑过 10 分钟还要加班，看你能拿多少分。打开网页就能玩",
  },
  productCta: {
    daily: "看今天的",
    "rednote-exporter": "了解一下",
    survivors: "马上玩",
  },
};

const en: Strings = {
  brand: "LAB115",
  tagline: "AI product lab",
  intro: "Making fun little things",
  metaDescription:
    "LAB115 is an independent AI product lab. We point large models at small, concrete problems and ship each idea as something you can actually use every day.",
  scrollHint: "See what we've made",
  productBlurb: {
    daily:
      "Dozens of blogs and magazines, read for you every morning — the few worth talking about",
    "rednote-exporter":
      "Save a RedNote post's images and videos in one click, and export note lists to CSV",
    survivors:
      "Dodge bugs, meetings and deadlines for 10 minutes, then work overtime for a high score. Plays in the browser",
  },
  productCta: {
    daily: "Read today's",
    "rednote-exporter": "Take a look",
    survivors: "Play now",
  },
};

export const STRINGS: Record<Lang, Strings> = { zh, en };

export function strings(lang: Lang): Strings {
  return STRINGS[lang];
}
