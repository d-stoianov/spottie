import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ImageUp, RotateCcw, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { COVER_IMAGE_TYPES, MAX_COVER_BYTES, type AlbumDto } from "@spottie/shared";
import { api } from "@/lib/api";
import { usePhotos } from "@/lib/queries";
import { useScrollLock } from "@/lib/useScrollLock";
import { FadeImg } from "./FadeImg";
import { Button, ErrorNote, Mark } from "./ui";

/**
 * Pick the album cover, which is also the banner on the guest page and the QR poster:
 * upload an image, choose one of the album's photos, or go back to automatic (first photo).
 */
export function CoverPicker({ album, onClose }: { album: AlbumDto; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const { data } = usePhotos(album.id, "all", "taken", 120, false, "cover");
  const ready = (data?.photos ?? []).filter((p) => p.status === "READY");

  const done = (updated: AlbumDto) => {
    qc.setQueryData(["album", album.id], updated);
    qc.invalidateQueries({ queryKey: ["albums"] });
    qc.invalidateQueries({ queryKey: ["album", album.id] });
  };
  const upload = useMutation({
    mutationFn: (img: File) => {
      if (!COVER_IMAGE_TYPES.includes(img.type as never)) throw new Error(t("errors.COVER_TYPE"));
      if (img.size > MAX_COVER_BYTES) throw new Error(t("errors.COVER_TOO_LARGE"));
      const form = new FormData();
      form.set("image", img, img.name);
      return api<AlbumDto>(`/albums/${album.id}/cover`, { method: "POST", body: form });
    },
    onSuccess: done,
  });
  const choose = useMutation({
    mutationFn: (photoId: string) => api<AlbumDto>(`/albums/${album.id}`, { method: "PATCH", json: { coverPhotoId: photoId } }),
    onSuccess: done,
  });
  const reset = useMutation({ mutationFn: () => api<AlbumDto>(`/albums/${album.id}/cover`, { method: "DELETE" }), onSuccess: done });
  const busy = upload.isPending || choose.isPending || reset.isPending;

  useScrollLock();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Portal to <body>: inside the page, ancestors (page transition, sticky header) clip or offset a fixed overlay.
  return createPortal(
    <div className="overlay-in fixed inset-0 z-[90] grid place-items-center overflow-y-auto overscroll-contain bg-night/65 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={t("cover.title")} className="window modal-in flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-6 pt-5">
          <div>
            <h2 className="text-[22px] leading-tight">{t("cover.title")}</h2>
            <p className="text-[13px] text-muted">{t("cover.hint")}</p>
          </div>
          <button onClick={onClose} className="btn btn-md btn-ghost size-9 p-0" aria-label={t("common.close")}>
            <X className="size-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 pb-6 pt-4">
          {/* Banner preview, at the guest page's proportions. */}
          <div className="peek relative aspect-[16/7] overflow-hidden rounded-2xl bg-night">
            {album.bannerUrl ? (
              <img src={album.bannerUrl} alt="" className="size-full object-cover" />
            ) : (
              <div className="grid size-full place-items-center">
                <Mark dark className="size-20" />
              </div>
            )}
            <span className="absolute left-3 top-3 rounded-lg bg-white/90 px-2 py-0.5 text-xs font-semibold text-ink">
              {t(`cover.source.${album.coverSource ?? "none"}`)}
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <input
              ref={file}
              type="file"
              accept={COVER_IMAGE_TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload.mutate(f);
                e.target.value = "";
              }}
            />
            <Button loading={upload.isPending} disabled={busy} onClick={() => file.current?.click()}>
              <ImageUp className="size-4" /> {t("cover.upload")}
            </Button>
            {album.coverSource !== "auto" && album.coverSource !== null && (
              <Button variant="secondary" loading={reset.isPending} disabled={busy} onClick={() => reset.mutate()}>
                <RotateCcw className="size-4" /> {t("cover.reset")}
              </Button>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">{t("cover.uploadHint")}</p>
          <div className="mt-3">
            <ErrorNote error={upload.error ?? choose.error ?? reset.error} />
          </div>

          <h3 className="mt-6 text-[17px]">{t("cover.fromAlbum")}</h3>
          {ready.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t("cover.noPhotos")}</p>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {ready.map((p) => {
                const current = album.coverSource === "photo" && album.coverPhotoId === p.id;
                return (
                  <button
                    key={p.id}
                    disabled={busy}
                    onClick={() => choose.mutate(p.id)}
                    className={`focus-ring group relative aspect-square overflow-hidden rounded-xl bg-canvas ${current ? "ring-[3px] ring-primary ring-offset-2" : ""}`}
                    aria-pressed={current}
                    aria-label={p.originalName}
                  >
                    <FadeImg src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                    {current && (
                      <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-primary text-white">
                        <Check className="size-3.5" strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
