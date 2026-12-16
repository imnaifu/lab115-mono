import type { ReactNode } from "react";
import { blocksOf } from "@/lib/paragraphs";
import type { SummaryText } from "@/lib/types";

/**
 * The two variants are the same SIZES now and differ only in leading — the hero
 * dek used to be a step larger and is not (see `thesis` below). The table stays
 * because it is where the dek and the prose are set against each other, which is
 * the pair that must not drift; `card` is unrendered today and kept so that
 * `variant` is a real choice rather than a parameter with one value.
 *
 * `rule` IS GONE AS A PROP, and what it used to draw — an ORANGE bar beside the
 * thesis, under a `TL;DR` label — is not what is there now. The label was the
 * part that was wrong: it made the page's first move be to point at its own
 * machinery. The dek has a rule again (see the note at the `<p>`), in the
 * accent, and no name.
 *
 * THE ACCENT RULES TWO BLOCKS on this page — the dek and 「为什么值得读」
 * below — and what tells them apart is the ground, the label and the `· · ·`
 * above the second one rather than the colour. The accent is Sokosoko's
 * yellow, and the poster draws its thesis rule (lib/share, POSTER.thesisRule)
 * in the same yellow.
 *
 * `label` is gone and stays gone — nothing here is labelled except that one
 * block.
 */
const SIZE = {
  hero: {
    /**
     * BODY SIZE, 700 WEIGHT, AND FULL-STRENGTH `text-ink`.
     *
     * IT WAS 18px. The old note argued that "bigger than the body says read this
     * first" — true, and it was buying that at the price of a third type size in
     * the first 200px of the page: a 30px headline, then 18px, then 16px, three
     * steps down before the reader has read a sentence of the piece. So the size
     * went and the distinction moved to weight and colour.
     *
     * COLOUR IS CARRYING MOST OF IT, and that is the correction this note exists
     * for. 700 against the prose's 600 at the same size is a difference you have
     * to look for. The obvious fix — 800 — is not available for free: Noto Serif
     * SC is cut into 101 unicode-range chunks PER WEIGHT at about 30KB each, and
     * weights share nothing, so one bolder paragraph would re-download the
     * chunks its ~60 characters touch. Measured: 60–150KB for one line. (Lora
     * has no 800 at all — its axis is 400..700 — so the English dek could not
     * have changed anyway, which means the bytes would buy the Chinese side
     * only.) Darkening to `text-ink` against the prose's `text-ink-mid` opens
     * the same gap wider and costs nothing, and it is how a standfirst is set in
     * most publications: darker than the body, not heavier than it.
     *
     * `leading-[1.7]` SURVIVES THE SIZE CHANGE and is now doing more of the work.
     * It is looser than the prose's own 1.85 by less than it looks, and it is
     * what stops a two-line dek packed at the body's rhythm reading as the first
     * paragraph rather than as the standfirst.
     */
    /* 600, DOWN FROM 700 (2026-12-16, the reader: 这里有点重了). With
       `antialiased` off the body, a 700 paragraph of 思源黑体 on a Mac is a
       dark slab under the headline; 600 is still two steps over the 400 prose
       and has the rule beside it. The link in app/layout.tsx loads the whole
       400..700 axis, so this costs no new font file. */
    thesis: "text-base leading-[1.7] font-semibold",
    heading: "-mb-3 text-base",
    /**
     * FULL-STRENGTH INK AND A SHORTER LINE (2026-12-16, the reader: 字颜色有点
     * 淡). The prose was `text-ink-mid` at 16px / 1.85 and ran the whole
     * 880px column: about 51 characters a line, in a grey that passes on
     * contrast (8.3) and still reads as faded over a screenful of 400-weight
     * 思源黑体. A long read is the one place the body should be the darkest text
     * on the page after its headline. So the dek above no longer differs from
     * it by colour: it has its weight and its rule, which against a 400 body
     * (the "600" in the note above is from the serif this replaced) is enough.
     *
     * 16px STAYS. It was 17px for an afternoon and the reader sent it back
     * (字体大了，改成 16): the colour and the measure were the complaint, not
     * the size.
     */
    para: "text-base leading-[1.85] text-ink",
    /**
     * NO MEASURE HERE: the article page's column is the measure (`narrow` on
     * PageShell, 680px, about 40 characters of this body), so the dek, the
     * picture and the prose fill it and share its edges with the headline
     * above and the exits below. The dek had its own `max-w-prose` and the
     * picture was centred in an 880px column, three widths in one screen.
     *
     * `gap-5`: paragraphs were 12px apart while the lines inside them had 13px
     * of air between them, so a screen of prose read as one block. 20px is
     * visibly more than the line gap; a heading takes most of it back
     * (`-mb-3`) to stay with the paragraph under it.
     */
    block: "gap-5",
  },
  card: {
    // Body copy is 16px here too. It was 14px, which reads as a caption next to
    // the 16px headings it sits under. Nothing renders this variant today — the
    // list rows draw their own dek, see ArticleCards — and it is kept so that
    // `variant` stays a real choice rather than a parameter with one value.
    thesis: "max-w-prose text-base leading-[1.65] font-bold",
    heading: "-mb-1 text-base",
    para: "text-base leading-[1.85] text-ink-mid",
    block: "gap-3",
  },
} as const;

/**
 * The summary: a one-sentence lead, then prose.
 *
 * LANGUAGE-BLIND, and that is the point: it takes ONE `SummaryText`, already
 * chosen. It used to take both halves plus the page's language and index by it,
 * which put the fallback rule — what an English page does when there is no
 * English half — inside a component whose job is typography. That rule now lives
 * in `summaryFor` (lib/take.ts), which every caller goes through, so there is one
 * answer to it instead of one per renderer.
 *
 * `leading-[1.85]` on the paragraphs is the one arbitrary number left in this
 * file, and it stays deliberately: the summaries were rewritten to be read
 * rather than skimmed, and Tailwind's nearest step down (`leading-relaxed`,
 * 1.625) takes back some of the air that change was for.
 *
 * The body arrives as ONE string and is split on blank lines — see
 * lib/paragraphs.ts. A numbered block is a section heading and is drawn heavier
 * and tight against the paragraph it introduces: the headings exist to let a
 * reader breathe and skip, and one styled like body copy does neither.
 */
export function Summary({
  summary,
  variant,
  lede,
}: {
  summary: SummaryText;
  variant: "hero" | "card";
  /* `lang` WAS A PROP — it existed only for the 「为什么值得读」 label, the one
     word this component printed itself. With that block gone the component is
     language-blind throughout: everything it draws is the take's own prose. */
  /**
   * SOMETHING TO DRAW BETWEEN THE DEK AND THE PROSE — the article page passes
   * its hero band here.
   *
   * A SLOT RATHER THAN THE PAGE RENDERING THE THREE PARTS ITSELF, because the
   * dek's typography belongs to this component (it is in the SIZE table beside
   * the prose it has to sit against) and the image's does not. The page tried
   * the other split first: draw the dek on the page, hand this component the
   * prose alone. That works until the dek and the prose disagree about size or
   * colour, which they would within a couple of edits, and the pair is the whole
   * reason `SIZE` exists.
   */
  lede?: ReactNode;
}) {
  const text = summary;
  const size = SIZE[variant];
  const blocks = blocksOf(text.text ?? "");
  /* `opening` LIVED HERE — the first prose block, which started two characters
     in (`indent-[2em]`). The indent went on 2026-12-01, on the page and on the
     poster together; paragraphs are told apart by the gap alone. */

  return (
    <div className={`mt-4 flex flex-col ${size.block}`}>
      {/**
       * THE DEK — the thesis, set as a standfirst under the headline.
       *
       * IT IS THE THESIS AND NOT 「为什么值得读」, and the two swapped places
       * for one round before the archive settled it. The reasoning that moved
       * `whyItMatters` up here was that the thesis often restates the headline —
       * measured, 6 of 22 overlap it by more than half — and that is true and is
       * not the point. A dek answers WHAT HAPPENED, which is the question a
       * reader still has after the headline and before the prose; 「所以呢」 is
       * a question they do not have yet. Three sentences of rising abstraction
       * before the first fact — headline, then implication, then prose — reads
       * as dense and advances nothing. Claim, then evidence, then implication.
       * See the note on `leadOf`'s absence in lib/take.
       *
       * NO LABEL AND NO RULE. It had `TL;DR` on an orange bar, and both are
       * gone: a reader does not need the field's name, and the one line under a
       * headline is the most expensive line on the page to spend on the word
       * "TL;DR". The typography says what this is, and it says it with WEIGHT
       * rather than size — see SIZE above.
       *
       * `max-w-prose` because a dek is read in one pass and a 40-em measure is
       * where that stops being comfortable; the prose below it is already inside
       * the card's own column.
       *
       * A RULE DOWN THE LEFT EDGE, AND A BAR USED TO BE HERE. What was
       * removed was an ORANGE bar plus a `TL;DR` label, and the label was the
       * part that was wrong — see above. The rule on its own does the opposite
       * job: it marks the block off without naming it, which is what a dek
       * wants. Without something here the dek was a bold paragraph, and once
       * its size dropped to the body's (see SIZE) it had only weight and colour
       * left to say "this is not the first paragraph".
       *
       * `border-brand`, THE ACCENT — Sokosoko's yellow since the restyle, the
       * old orange before it, and `border-ink-soft` for one round in between.
       * 3px where the orange was 2: yellow on white is a fill rather than a
       * line colour, and a 2px stroke of it barely registers. The argument for
       * the quiet grey was that the accent on this page meant
       * 「为什么值得读」 — our judgement, a different voice — and that a second
       * accent rule would make the dek look like the same kind of block.
       *
       * IT IS THE SITE'S ONE ACCENT AND THE DEK IS THE PAGE'S FIRST LINE, which
       * is the better claim: the accent belongs on the thing a reader meets
       * first, and a grey hairline beside the opening sentence reads as a
       * disabled version of the block below it rather than as a quieter one.
       * WHAT NOW SEPARATES THE TWO is everything else — the well below has a
       * `bg-page-deep` ground, a label, and `· · ·` above it; this is a rule
       * beside bare text. The poster draws the same thesis rule
       * (POSTER.thesisRule in lib/share) in the same yellow, so the page and
       * the image agree about that sentence.
       *
       * `border-line` was the third candidate and it is a hairline: too faint
       * to mark anything at this width.
       */}
      {text.thesis ? (
        <p
          className={`border-l-[3px] border-brand pl-4 text-ink ${size.thesis}`}
        >
          {text.thesis}
        </p>
      ) : null}

      {/* The hero band, when a caller has one. `-mx-*` is NOT applied here: the
          band runs to the page column's own gutter, not past it, so that the
          image's left edge lines up with the dek above and the prose below.
          See the `lede` prop. */}
      {lede ? <div className="mt-2 mb-2">{lede}</div> : null}

      {/* `data-para` indexes the blocks in the order the poster route draws
          them, so a text selection can be mapped back to what to highlight.

          The negative margin on a heading (SIZE) eats part of the gap below
          it: a heading belongs to the paragraph under it, not to the one
          above. */}
      {blocks.map((block, i) => (
        <p
          data-para={i}
          className={
            block.kind === "heading"
              ? `font-bold text-ink ${size.heading}`
              : // No first-line indent, on any paragraph — see the note where
                // `opening` used to be. The poster matches.
                `font-normal ${size.para}`
          }
          key={i}
        >
          {block.text}
        </p>
      ))}

      {/* 「为什么值得读」 WAS HERE — `summary.whyItMatters` in a quiet well under the
          prose, after a `· · ·` break. It went on 2026-12-01 with the long read,
          the last thing that wrote it; archived takes that carry the field no
          longer show it. See `SummaryText.whyItMatters`. */}
    </div>
  );
}
