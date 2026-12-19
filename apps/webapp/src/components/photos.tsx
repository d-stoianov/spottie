import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, CalendarDays, Check, FileImage, ImagePlus, ScanFace, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AlbumDto, PhotoDto } from "@spottie/shared";
import { api } from "@/lib/api";
import { fmt } from "@/i18n";
import { formatBytes } from "@/lib/upload";
import { FadeImg } from "./FadeImg";
import { Lightbox } from "./Lightbox";
import { StatusBadge, statusLabel } from "./StatusBadge";
import { Button } from "./ui";

/**
 * One photo in the library grid: status chip, details on hover, and a round
 * check in the corner. Once anything is selected, a click toggles selection.
 */
export function Tile({
  photo: p,
  byTaken,
  selected,
  selecting,
  isCover,
  onOpen,
  onToggle,
}: {
  photo: PhotoDto;
  byTaken: boolean;
  selected: boolean;
  selecting: boolean;
  isCover: boolean;
  onOpen: () => void;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const pending = p.thumbUrl === p.url && (p.status === "QUEUED" || p.status === "PROCESSING");
  return (
    <div className={`group absolute inset-0 overflow-hidden rounded-lg bg-night-2 transition-[box-shadow] ${selected ? "ring-[3px] ring-primary" : ""}`}>
      <button onClick={selecting ? onToggle : onOpen} className="focus-ring absolute inset-0 rounded-lg" aria-label={p.originalName}>
        {pending ? (
          <div className="size-full animate-pulse bg-night-3" />
        ) : (
          <FadeImg
            src={p.thumbUrl}
            alt=""
            loading="lazy"
            className={`size-full object-cover duration-500 ${selected ? "scale-[0.94] rounded-md" : "group-hover:scale-[1.03]"}`}
          />
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-1 bg-gradient-to-t from-night/85 to-transparent px-2.5 pb-2 pt-6 text-left opacity-0 transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100">
          <span className="block truncate text-[13px] font-medium text-white">{p.originalName}</span>
          <span className="block text-[11px] text-white/70">
            {byTaken ? (p.takenAt ? fmt.captureTime(p.takenAt) : t("library.noCaptureTime")) : fmt.dateTime(p.createdAt)} · {statusLabel(p.status, p.faceCount)}
          </span>
        </span>
      </button>
      <span className="pointer-events-none absolute right-1.5 top-1.5 flex gap-1">
        {isCover && (
          <span className="inline-flex items-center gap-1 rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-bold text-white">
            <Star className="size-3" fill="currentColor" /> {t("library.cover")}
          </span>
        )}
        <StatusBadge status={p.status} />
      </span>
      <button
        onClick={onToggle}
        aria-pressed={selected}
        aria-label={t("library.select")}
        className={`focus-ring absolute left-1.5 top-1.5 grid size-6 place-items-center rounded-full border-2 transition-all ${
          selected
            ? "border-primary bg-primary text-white opacity-100"
            : `border-white/90 bg-night/30 text-transparent backdrop-blur hover:bg-night/50 ${selecting ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"}`
        }`}
      >
        <Check className="size-3.5" strokeWidth={3} />
      </button>
    </div>
  );
}

export function Popover({ children, onClose, className = "" }: { children: React.ReactNode; onClose: () => void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    setTimeout(() => document.addEventListener("mousedown", onDown));
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div ref={ref} className={`modal-in absolute z-30 rounded-xl border border-night-line bg-night-2 p-1.5 text-night-text shadow-[0_18px_40px_-12px_rgb(0_0_0/0.7)] ${className}`}>
      {children}
    </div>
  );
}

export function PopoverItem({ icon: Icon, label, sub, onClick }: { icon: typeof ImagePlus; label: string; sub?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${onClick ? "focus-ring hover:bg-white/10" : ""}`}>
      <Icon className="mt-0.5 size-4 shrink-0 text-night-muted" strokeWidth={1.75} />
      <span>
        <span className="block text-sm">{label}</span>
        {sub && <span className="block text-xs text-night-muted">{sub}</span>}
      </span>
    </Tag>
  );
}

export function PhotoViewer({
  photos,
  index,
  onIndex,
  album,
  onClose,
}: {
  photos: PhotoDto[];
  index: number;
  onIndex: (i: number) => void;
  album: AlbumDto;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [revealed, setRevealed] = useState<string | null>(null);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["photos", album.id] });
    qc.invalidateQueries({ queryKey: ["album", album.id] });
  };
  const del = useMutation({
    mutationFn: (photo: PhotoDto) => api(`/albums/${album.id}/photos/${photo.id}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      if (photos.length <= 1) onClose();
      else onIndex(Math.min(index, photos.length - 2));
    },
  });
  const cover = useMutation({
    mutationFn: (photo: PhotoDto) => api(`/albums/${album.id}`, { method: "PATCH", json: { coverPhotoId: photo.id } }),
    onSuccess: refresh,
  });

  const items = photos.map((p) => ({ ...p, src: p.url, thumb: p.thumbUrl, title: p.originalName }));

  return (
    <Lightbox
      items={items}
      index={index}
      onIndex={onIndex}
      onClose={onClose}
      renderPhoto={(p) =>
        p.status === "NSFW" && revealed !== p.id ? (
          <div className="relative flex size-full items-center justify-center">
            <img src={p.thumbUrl} alt="" className="max-h-full max-w-full rounded-lg object-contain" />
            <div className="glass-dark absolute max-w-xs rounded-xl p-5 text-center">
              <p className="font-semibold">{t("library.hiddenTitle")}</p>
              <p className="mt-1 text-sm text-night-muted">{t("library.hiddenBody")}</p>
              <Button variant="night" size="sm" className="mt-4" onClick={() => setRevealed(p.id)}>
                {t("library.showOriginal")}
              </Button>
            </div>
          </div>
        ) : (
          <img src={p.url} alt={p.originalName} className="max-h-full max-w-full select-none object-contain" draggable={false} />
        )
      }
      actions={(p) => (
        <>
          {album.coverSource === "photo" && album.coverPhotoId === p.id ? (
            // Already the cover: say so instead of offering to set it again.
            <span className="btn btn-sm cursor-default text-primary">
              <Star className="size-3.5" fill="currentColor" /> <span className="hidden sm:inline">{t("library.isCover")}</span>
            </span>
          ) : (
            <Button size="sm" variant="night" loading={cover.isPending} disabled={p.status !== "READY"} onClick={() => cover.mutate(p)}>
              <Star className="size-3.5" /> <span className="hidden sm:inline">{t("library.useAsCover")}</span>
            </Button>
          )}
          <Button size="sm" variant="night" className="text-[#ff8a8d]" loading={del.isPending} onClick={() => del.mutate(p)}>
            <Trash2 className="size-3.5" /> <span className="hidden sm:inline">{t("library.deletePhoto")}</span>
          </Button>
        </>
      )}
      info={(p) => (
        <div className="space-y-1">
          <PopoverItem icon={Camera} label={t("library.captureTime")} sub={p.takenAt ? fmt.captureTime(p.takenAt) : t("library.noCaptureTime")} />
          <PopoverItem icon={CalendarDays} label={t("library.uploadDate")} sub={fmt.dateTime(p.createdAt)} />
          <PopoverItem icon={ScanFace} label={t("library.faces")} sub={statusLabel(p.status, p.faceCount)} />
          <PopoverItem
            icon={FileImage}
            label={t("library.formatSize")}
            sub={`${p.originalName.split(".").pop()?.toUpperCase()} · ${formatBytes(p.size)}${p.width ? ` · ${p.width}×${p.height}` : ""}`}
          />
          {p.error && <PopoverItem icon={X} label={t("library.error")} sub={p.error} />}
        </div>
      )}
    />
  );
}
