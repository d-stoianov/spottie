import type { ImgHTMLAttributes } from "react";

/** <img> that fades in once loaded (also when it comes from cache). */
export function FadeImg({ className = "", onLoad, ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  return (
    <img
      {...props}
      ref={(el) => {
        if (el?.complete && el.naturalWidth) el.classList.add("is-loaded");
      }}
      onLoad={(e) => {
        e.currentTarget.classList.add("is-loaded");
        onLoad?.(e);
      }}
      className={`fade-img ${className}`}
    />
  );
}
