import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, FileImage, ImagePlus, RefreshCw, ScanFace, Star, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AlbumDto, PhotoDto } from "@spotme/shared";
import { api } from "@/lib/api";
import { usePhotos, type PhotoFilter } from "@/lib/queries";
import { formatBytes } from "@/lib/upload";
import { StatusBadge, statusLabel } from "./StatusBadge";
import { Button, shortDate } from "./ui";

/** Dark photo library, after reference 02. */
export function PhotoLibrary({ album, onAddPhotos }: { album: AlbumDto; onAddPhotos: (folder: boolean) => void }) {
  const [filter, setFilter] = useState<PhotoFilter>("all");
  const [limit, setLimit] = useState(60);
  const [selected, setSelected] = useState<PhotoDto | null>(null);
  const [menu, setMenu] = useState(false);
  const s = album.stats;
  const version = [s.total, s.ready, s.processing, s.noFaces, s.failed, s.duplicates].join(".");
  const { data } = usePhotos(album.id, filter, limit, s.processing > 0, version);
  const qc = useQueryClient();
  const retry = useMutation({
    mutationFn: () => api(`/albums/${album.id}/photos/retry`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["album", album.id] }),
  });

  const chips: [PhotoFilter, string, number][] = [
    ["all", "All photos", s.total],
    ["issues", "Needs attention", s.noFaces + s.failed + s.duplicates],
  ];

  return (
    <section className="overflow-hidden rounded-[var(--radius-card)] bg-night text-night-text">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-night-line px-5 py-4">
        <div className="flex flex-wrap gap-2">
          {chips.map(([key, label, n]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`focus-ring inline-flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition-colors ${
                filter === key ? "bg-night-3 text-night-text" : "bg-night-2 text-night-muted hover:text-night-text"
              }`}
            >
              {label} <span className="tabular-nums text-night-muted">{n}</span>
            </button>
          ))}
        </div>
        <div className="text-center">
          <p className="text-[17px] font-semibold">Library</p>
          <p className="text-xs text-night-muted">
            {s.total.toLocaleString()} photos, {s.faces.toLocaleString()} faces
          </p>
        </div>
        <div className="relative flex justify-end gap-2">
          {s.failed > 0 && (
            <Button size="sm" variant="night" loading={retry.isPending} onClick={() => retry.mutate()} title="Retry failed photos">
              <RefreshCw className="size-3.5" /> Retry {s.failed}
            </Button>
          )}
          <button
            onClick={() => setMenu((v) => !v)}
            className="focus-ring grid size-9 place-items-center rounded-lg bg-white text-night hover:bg-white/90"
            aria-label="Add photos"
            aria-expanded={menu}
          >
            <ImagePlus className="size-[18px]" />
          </button>
          {menu && (
            <Popover onClose={() => setMenu(false)} className="right-0 top-11 w-48">
              <PopoverItem
                icon={ImagePlus}
                label="Upload photos"
                onClick={() => {
                  setMenu(false);
                  onAddPhotos(false);
                }}
              />
              <PopoverItem
                icon={FileImage}
                label="Upload folder"
                onClick={() => {
                  setMenu(false);
                  onAddPhotos(true);
                }}
              />
            </Popover>
          )}
        </div>
      </div>

      <div className="p-5">
        {data && data.photos.length === 0 ? (
          <p className="py-16 text-center text-sm text-night-muted">
            {filter === "all" ? "No photos yet. Upload or import to get started." : "Nothing needs attention."}
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
            {data?.photos.map((p) => (
              <button key={p.id} onClick={() => setSelected(p)} className="focus-ring group rounded-lg text-left">
                <div
                  className={`relative aspect-square overflow-hidden rounded-lg bg-night-2 ${
                    selected?.id === p.id ? "ring-2 ring-white ring-offset-2 ring-offset-night" : ""
                  }`}
                >
                  {p.thumbUrl !== p.url || (p.status !== "QUEUED" && p.status !== "PROCESSING") ? (
                    <img src={p.thumbUrl} alt={p.originalName} loading="lazy" className="size-full object-cover transition-opacity group-hover:opacity-90" />
                  ) : (
                    <div className="size-full animate-pulse bg-night-3" />
                  )}
                  <span className="absolute left-2 top-2">
                    <StatusBadge status={p.status} />
                  </span>
                </div>
                <p className="mt-2 truncate text-sm font-medium">{p.originalName}</p>
                <p className="text-xs text-night-muted">
                  {shortDate(p.createdAt)} · {statusLabel(p.status, p.faceCount)}
                </p>
              </button>
            ))}
          </div>
        )}
        {data && data.total > data.photos.length && (
          <div className="mt-8 text-center">
            <Button variant="night" onClick={() => setLimit((l) => l + 120)}>
              Show more ({(data.total - data.photos.length).toLocaleString()} left)
            </Button>
          </div>
        )}
      </div>
      {selected && <PhotoViewer photo={selected} album={album} onClose={() => setSelected(null)} />}
    </section>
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
    <div ref={ref} className={`fade-up absolute z-30 rounded-xl border border-night-line bg-night-2 p-1.5 text-night-text shadow-2xl shadow-black/40 ${className}`}>
      {children}
    </div>
  );
}

function PopoverItem({ icon: Icon, label, sub, onClick }: { icon: typeof ImagePlus; label: string; sub?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag onClick={onClick} className={`flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left ${onClick ? "focus-ring hover:bg-night-3" : ""}`}>
      <Icon className="mt-0.5 size-4 shrink-0 text-night-muted" strokeWidth={1.75} />
      <span>
        <span className="block text-sm">{label}</span>
        {sub && <span className="block text-xs text-night-muted">{sub}</span>}
      </span>
    </Tag>
  );
}

function PhotoViewer({ photo, album, onClose }: { photo: PhotoDto; album: AlbumDto; onClose: () => void }) {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["photos", album.id] });
    qc.invalidateQueries({ queryKey: ["album", album.id] });
  };
  const del = useMutation({
    mutationFn: () => api(`/albums/${album.id}/photos/${photo.id}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      onClose();
    },
  });
  const cover = useMutation({
    mutationFn: () => api(`/albums/${album.id}`, { method: "PATCH", json: { coverPhotoId: photo.id } }),
    onSuccess: refresh,
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex bg-black/85 backdrop-blur-sm" role="dialog" aria-modal onClick={onClose}>
      <div className="flex min-w-0 flex-1 items-center justify-center p-6" onClick={(e) => e.stopPropagation()}>
        <img src={photo.url} alt={photo.originalName} className="max-h-full max-w-full rounded-lg object-contain" />
      </div>
      <aside className="flex w-80 shrink-0 flex-col gap-1 border-l border-night-line bg-night p-4 text-night-text" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-2">
          <p className="min-w-0 break-words text-[15px] font-semibold">{photo.originalName}</p>
          <button onClick={onClose} className="focus-ring rounded-lg p-1 text-night-muted hover:bg-night-2 hover:text-night-text" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="rounded-xl bg-night-2 p-1.5">
          <PopoverItem icon={CalendarDays} label="Upload date" sub={shortDate(photo.createdAt)} />
          <PopoverItem icon={ScanFace} label="Faces" sub={statusLabel(photo.status, photo.faceCount)} />
          <PopoverItem
            icon={FileImage}
            label="Format and size"
            sub={`${photo.originalName.split(".").pop()?.toUpperCase()} ${formatBytes(photo.size)}${photo.width ? ` · ${photo.width}×${photo.height}` : ""}`}
          />
          {photo.error && <PopoverItem icon={X} label="Error" sub={photo.error} />}
        </div>
        <div className="mt-auto flex flex-col gap-2 pt-4">
          <Button variant="night" loading={cover.isPending} onClick={() => cover.mutate()}>
            <Star className="size-4" /> Use as album cover
          </Button>
          <Button variant="night" className="text-[#ff8a8d]" loading={del.isPending} onClick={() => del.mutate()}>
            <Trash2 className="size-4" /> Delete photo
          </Button>
        </div>
      </aside>
    </div>
  );
}
