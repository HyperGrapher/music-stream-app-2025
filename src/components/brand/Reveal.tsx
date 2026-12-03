"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

type RevealProps = {
  as?: "div" | "section" | "li" | "p" | "span" | "article" | "header";
  /** Delay in ms, for staggering siblings. */
  delay?: number;
  className?: string;
  children?: React.ReactNode;
  id?: string;
  "aria-labelledby"?: string;
};

/**
 * Enter-on-scroll (docs/styling-prd.md 3.7): a short rise + fade the first time the element scrolls into view.
 * Progressive enhancement: the hidden state only applies once JS has armed the element (`data-reveal="armed"`), so the
 * content is visible without JS, and under reduced motion it is never hidden.
 */
export function Reveal({ as: Comp = "div", delay = 0, className, children, ...rest }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Reduced motion has nothing to animate, so nothing is ever hidden. Already on screen at load: show without
    // animating, so above-the-fold content never flashes.
    const rect = el.getBoundingClientRect();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || (rect.top < window.innerHeight * 0.92 && rect.bottom > 0)) {
      el.dataset.reveal = "shown";
      return;
    }
    // Hide instantly: arming must not play the reveal transition backwards (a visible fade-out on load).
    el.style.transitionProperty = "none";
    el.dataset.reveal = "armed";
    void el.offsetHeight;
    el.style.transitionProperty = "";
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.dataset.reveal = "shown";
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <Comp
      // One element type at a time; the ref only needs HTMLElement members.
      ref={ref as React.Ref<never>}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={cn(
        "transition-[opacity,translate] duration-[var(--dur-reveal)] ease-out-expo",
        "data-[reveal=armed]:translate-y-8 data-[reveal=armed]:opacity-0",
        className,
      )}
      {...rest}
    >
      {children}
    </Comp>
  );
}
