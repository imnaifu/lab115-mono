"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Fades its children in, rising a little, the first time they scroll into view.
 *
 * This is what makes the products arrive one at a time: each panel's text and
 * picture sit in their own Reveal, and nothing shows until the reader gets
 * there. It happens once — scrolling back up does not replay it, because a page
 * that keeps re-animating what has already been read is tiring.
 *
 * `delay` (ms) staggers two Reveals that enter together, so the picture follows
 * the text rather than landing with it.
 *
 * Hidden is the DEFAULT state in the markup, which would leave the content
 * invisible forever where the script never runs. Two guards: a reader who asked
 * for reduced motion gets it shown outright (`motion-reduce:`), and the page
 * carries a `<noscript>` rule that undoes the hiding for `.reveal`.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      // A quarter of it has to be on screen: at the very edge the fade would
      // play where nobody is looking yet.
      { threshold: 0.25 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={element}
      style={{ transitionDelay: `${delay}ms` }}
      className={`reveal transition-[opacity,translate] duration-700 ease-out motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none ${
        shown ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}
