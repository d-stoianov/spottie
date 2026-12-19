import { ChevronLeft, ChevronRight, Info, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useScrollLock } from "@/lib/useScrollLock";
import { useTranslation } from "react-i18next";

export interface LightboxItem {
  id: string;
  src: string;
  thumb: string;
  title?: string;
}

/**
 * Full-screen photo viewer, portalled to <body> so it always sits above the app
 * chrome. ←/→ navigate, Esc closes, `i` toggles the info panel.
 */
export function Lightbox<T extends LightboxItem>({
  items,
  index,
  onIndex,
  onClose,
  actions,
  info,
  renderPhoto,
}: {
  items: T[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
  actions?: (item: T) => ReactNode;
  info?: (item: T) => ReactNode;
  renderPhoto?: (item: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const item = items[index];
  const [showInfo, setShowInfo] = useState(() => window.innerWidth >= 1024);
  const strip = useRef<HTMLDivElement>(null);

  const go = useCallback((d: number) => onIndex(Math.min(items.length - 1, Math.max(0, index + d))), [index, items.length, onIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "i" && info) setShowInfo((v) => !v);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [go, onClose, info]);

  // Keep the active thumbnail in view.
  useEffect(() => {
    strip.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }, [index]);

  useScrollLock();
  if (!item) return null;

  return createPortal(
    <div className="overlay-in fixed inset-0 z-[100] flex flex-col bg-[#080e1b] text-night-text" role="dialog" aria-modal aria-label={item.title}>
      {/* Top bar */}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] px-3 sm:px-4">
        <button onClick={onClose} className="btn btn-night size-9 p-0" aria-label={t("common.close")}>
          <X className="size-4" />
        </button>
        <div className="min-w-0 flex-1">
          {item.title && <p className="truncate text-sm font-medium">{item.title}</p>}
          <p className="text-xs text-night-muted">{t("library.counter", { n: index + 1, total: items.length })}</p>
        </div>
        <div className="flex items-center gap-2">
          {actions?.(item)}
          {info && (
            <button
              onClick={() => setShowInfo((v) => !v)}
              className={`btn btn-night size-9 p-0 ${showInfo ? "bg-white/15" : ""}`}
              aria-label={t("library.info")}
              aria-pressed={showInfo}
            >
              <Info className="size-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Stage */}
        <div className="relative flex min-w-0 flex-1 items-center justify-center p-4 sm:p-8">
          <div key={item.id} className="page-in flex size-full items-center justify-center">
            {renderPhoto ? renderPhoto(item) : <img src={item.src} alt={item.title ?? ""} className="max-h-full max-w-full select-none object-contain" draggable={false} />}
          </div>
          {index > 0 && (
            <button onClick={() => go(-1)} className="btn btn-night absolute left-3 top-1/2 size-11 -translate-y-1/2 rounded-full p-0 sm:left-5" aria-label={t("library.prev")}>
              <ChevronLeft className="size-5" />
            </button>
          )}
          {index < items.length - 1 && (
            <button onClick={() => go(1)} className="btn btn-night absolute right-3 top-1/2 size-11 -translate-y-1/2 rounded-full p-0 sm:right-5" aria-label={t("library.next")}>
              <ChevronRight className="size-5" />
            </button>
          )}
        </div>

        {/* Info panel */}
        {info && showInfo && (
          <aside className="hidden w-80 shrink-0 overflow-y-auto border-l border-white/[0.06] bg-white/[0.02] p-4 lg:block">{info(item)}</aside>
        )}
      </div>

      {/* Filmstrip */}
      {items.length > 1 && (
        <div ref={strip} className="flex h-20 shrink-0 items-center gap-1.5 overflow-x-auto border-t border-white/[0.06] px-3 [scrollbar-width:none]">
          {items.map((it, i) => (
            <button
              key={it.id}
              data-i={i}
              onClick={() => onIndex(i)}
              className={`h-14 w-14 shrink-0 overflow-hidden rounded-md transition-[opacity,box-shadow] duration-200 ${
                i === index ? "opacity-100 ring-2 ring-white ring-offset-2 ring-offset-[#080e1b]" : "opacity-45 hover:opacity-80"
              }`}
              aria-label={it.title}
            >
              <img src={it.thumb} alt="" loading="lazy" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
