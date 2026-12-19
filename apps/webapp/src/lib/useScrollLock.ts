import { useEffect } from "react";

let locks = 0;

/**
 * Freeze page scrolling while a modal or viewer is open. Pads the body by the scrollbar's width so
 * the page behind doesn't jump sideways. Nested locks (viewer over a modal) are counted.
 */
export function useScrollLock(active = true) {
  useEffect(() => {
    if (!active) return;
    const body = document.body;
    if (locks++ === 0) {
      const gap = window.innerWidth - document.documentElement.clientWidth;
      body.style.overflow = "hidden";
      if (gap > 0) body.style.paddingRight = `${gap}px`;
    }
    return () => {
      if (--locks === 0) {
        body.style.overflow = "";
        body.style.paddingRight = "";
      }
    };
  }, [active]);
}
