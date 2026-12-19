import { useTranslation } from "react-i18next";
import { AlertCircle, Check, ImageIcon, RotateCw, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { formatBytes, useTransferRate, type UploadItem, type UploadState } from "@/lib/upload";
import { Button } from "./ui";

/** How many thumbnails the strip shows: the files in flight, a few just finished and the next ones. */
const STRIP = 9;

/** The files near the upload's front: what is being sent now, with a little before and after. */
function stripWindow(items: UploadItem[]) {
  const firstOpen = items.findIndex((i) => i.status === "queued" || i.status === "uploading");
  const front = firstOpen === -1 ? items.length : firstOpen;
  const start = Math.max(0, Math.min(front - 3, items.length - STRIP));
  return items.slice(start, start + STRIP);
}

/** A local preview of a file being uploaded (formats the browser can't show, like HEIC, get an icon). */
function FileThumb({ item }: { item: UploadItem }) {
  const [url, setUrl] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    const u = URL.createObjectURL(item.file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [item.file]);
  const pct = item.file.size ? item.loaded / item.file.size : 0;
  return (
    <span className="upload-thumb relative size-12 shrink-0 overflow-hidden rounded-xl bg-canvas ring-1 ring-line">
      {url && !broken ? (
        <img
          src={url}
          alt=""
          decoding="async"
          onError={() => setBroken(true)}
          className={`size-full object-cover transition-[opacity,filter] duration-300 ${item.status === "queued" ? "opacity-40 grayscale" : ""}`}
        />
      ) : (
        <span className="grid size-full place-items-center text-subtle">
          <ImageIcon className="size-5" />
        </span>
      )}
      {item.status === "uploading" && (
        <span className="absolute inset-0 grid place-items-center bg-ink/35">
          <svg viewBox="0 0 36 36" className="size-7 -rotate-90">
            <circle cx="18" cy="18" r="15" fill="none" stroke="rgb(255 255 255 / 0.35)" strokeWidth="3.5" />
            <circle
              cx="18"
              cy="18"
              r="15"
              fill="none"
              stroke="white"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={`${Math.max(0.04, pct) * 94.25} 94.25`}
              className="transition-[stroke-dasharray] duration-200"
            />
          </svg>
        </span>
      )}
      {item.status === "done" && (
        <span className="pop-in absolute right-1 bottom-1 grid size-4 place-items-center rounded-full bg-ok text-white shadow">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
      {item.status === "failed" && (
        <span className="absolute inset-0 grid place-items-center bg-danger/70 text-white">
          <AlertCircle className="size-5" />
        </span>
      )}
    </span>
  );
}

function useDuration() {
  const { i18n } = useTranslation();
  return useMemo(() => {
    const unit = (u: "second" | "minute" | "hour") => new Intl.NumberFormat(i18n.language, { style: "unit", unit: u, unitDisplay: "short", maximumFractionDigits: 0 });
    return (s: number) => (s < 60 ? unit("second").format(Math.max(1, Math.ceil(s))) : s < 3600 ? unit("minute").format(Math.ceil(s / 60)) : unit("hour").format(s / 3600));
  }, [i18n.language]);
}

/**
 * Upload progress: overall bar with percent, speed and time left, a strip of the photos going up (each with
 * its own ring), cancel; afterwards a summary with "retry" for the ones that failed.
 */
export function UploadProgress({ state, onCancel, onRetry, tone = "plain" }: { state: UploadState; onCancel: () => void; onRetry: () => void; tone?: "plain" | "boxed" }) {
  const { t } = useTranslation();
  const duration = useDuration();
  const { rate, secondsLeft } = useTransferRate(state.bytesDone, state.bytesTotal, state.active);
  const pct = state.bytesTotal ? Math.min(100, Math.round((state.bytesDone / state.bytesTotal) * 100)) : 0;
  const strip = stripWindow(state.items);
  const left = state.items.filter((i) => i.status === "failed" || i.status === "queued").length;
  const box = tone === "boxed" ? "rounded-xl bg-canvas p-3" : "";

  if (!state.active && !state.items.length) return null;

  if (!state.active) {
    const allGood = !left && !state.error;
    return (
      <div className={`fade-up flex flex-wrap items-center gap-3 ${box}`}>
        <span className={`grid size-10 shrink-0 place-items-center rounded-full ${allGood ? "bg-ok/10 text-ok" : "bg-primary-soft text-coral"}`}>
          {allGood ? <Check className="pop-in size-5" strokeWidth={2.5} /> : <AlertCircle className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {state.cancelled ? t("upload.stopped", { count: state.done }) : t("upload.uploaded", { count: state.done })}
          </p>
          <p className="text-[13px] text-muted">{state.done > 0 ? t("upload.scanning") : t("upload.nothingSent")}</p>
        </div>
        {left > 0 && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RotateCw className="size-4" />
            {state.cancelled ? t("upload.resume", { count: left }) : t("upload.retryFailed", { count: left })}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className={`space-y-3 ${box}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{t("upload.uploading", { done: state.done, total: state.total })}</p>
          <p className="text-[13px] tabular-nums text-muted">
            {formatBytes(state.bytesDone)} / {formatBytes(state.bytesTotal)}
            {rate > 0 && ` · ${t("upload.speed", { speed: formatBytes(rate) })}`}
            {secondsLeft !== null && ` · ${t("upload.timeLeft", { time: duration(secondsLeft) })}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="font-[family-name:var(--font-display)] text-xl font-bold tabular-nums text-ink">{pct}%</span>
          <button
            type="button"
            onClick={onCancel}
            title={t("upload.cancel")}
            aria-label={t("upload.cancel")}
            className="focus-ring grid size-8 place-items-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white ring-1 ring-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="upload-bar h-full rounded-full bg-primary transition-[width] duration-300" style={{ width: `${pct}%` }} />
      </div>
      {strip.length > 1 && (
        // The strip fades out on the right: there are more photos than fit.
        <div className="flex gap-2 overflow-hidden [mask-image:linear-gradient(to_right,black_80%,transparent)]" aria-hidden>
          {strip.map((item) => (
            <FileThumb key={`${item.file.name}:${item.file.size}:${item.file.lastModified}`} item={item} />
          ))}
        </div>
      )}
      <p className="text-[13px] text-muted">{t("upload.keepOpen")}</p>
    </div>
  );
}
