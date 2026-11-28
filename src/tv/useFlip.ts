import { useCallback, useLayoutEffect, useRef } from "react";

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * FLIP animation for ranked lists: when the order changes, every row glides
 * from its old position to its new one; rows that moved up glow briefly.
 * `orderKey` must change whenever the order changes (e.g. keys joined).
 */
export function useFlip(orderKey: string) {
  const elements = useRef(new Map<string, HTMLElement>());
  const lastTops = useRef(new Map<string, number>());

  useLayoutEffect(() => {
    const tops = new Map<string, number>();
    elements.current.forEach((el, key) => tops.set(key, el.getBoundingClientRect().top));
    if (!reducedMotion()) {
      tops.forEach((top, key) => {
        const previous = lastTops.current.get(key);
        if (previous === undefined || Math.abs(previous - top) < 1) return;
        const el = elements.current.get(key)!;
        const dy = previous - top;
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], {
          duration: 900,
          easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
        });
        if (dy > 0) {
          el.animate(
            [
              { boxShadow: "0 0 0 3px rgb(227 199 102 / 0.95), 0 0 40px 6px rgb(227 199 102 / 0.45)" },
              { boxShadow: "0 0 0 0 rgb(227 199 102 / 0)" },
            ],
            { duration: 2200, easing: "ease-out" },
          );
        }
      });
    }
    lastTops.current = tops;
  }, [orderKey]);

  return useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) elements.current.set(key, el);
      else elements.current.delete(key);
    },
    [],
  );
}
