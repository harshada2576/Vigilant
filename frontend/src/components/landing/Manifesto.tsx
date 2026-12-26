"use client";

import * as React from "react";

/** Words fill from grey to paper as the block scrolls through the viewport. */
export function Manifesto({ text }: { text: string }) {
  const ref = React.useRef<HTMLParagraphElement>(null);
  const words = text.split(" ");

  React.useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spans = Array.from(el.querySelectorAll<HTMLSpanElement>("[data-word]"));
    let frame = 0;
    const paint = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const viewport = window.innerHeight;
      const progress = Math.min(1, Math.max(0, (viewport * 0.85 - rect.top) / (rect.height + viewport * 0.35)));
      const head = progress * (spans.length + 3);
      spans.forEach((span, index) => {
        span.style.opacity = String(0.28 + 0.72 * Math.min(1, Math.max(0, (head - index) / 3)));
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <p ref={ref} className="font-heading text-[clamp(1.75rem,4.2vw,3.25rem)] font-medium leading-[1.25] tracking-[-0.03em]">
      {words.map((word, index) => (
        <React.Fragment key={index}>
          <span data-word>{word}</span>{" "}
        </React.Fragment>
      ))}
    </p>
  );
}
