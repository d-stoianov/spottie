import { useTranslation } from "react-i18next";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronLeft, Download } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import type { MatchDto, PublicAlbumDto, PublicPhotosDto } from "@spottie/shared";
import { LanguageSwitcher } from "@spottie/ui";
import { FadeImg } from "@/components/FadeImg";
import { Lightbox } from "@/components/Lightbox";
import { Logo, Mark, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/urls";
import { NotFound } from "./NotFound";

type GuestPhoto = { id: string; url: string; thumbUrl: string; width: number | null; height: number | null; takenAt: string | null };

/** Event order: capture time, photos without one last. */
const byTakenAt = <T extends { takenAt: string | null }>(list: T[]) => {
  const at = (iso: string | null) => (iso ? Date.parse(iso) : Infinity);
  return [...list].sort((a, b) => at(a.takenAt) - at(b.takenAt));
};

/**
 * Guest results in the dark library style (reference 02): the photos a selfie found (/a/:slug/m/:matchId)
 * and, when the album's creator allows it, every photo in the album (the "All photos" tab, or /a/:slug/all).
 */
export function GuestMatch() {
  const { t } = useTranslation();
  const { slug = "", matchId } = useParams();
  const match = useQuery({ queryKey: ["match", matchId], queryFn: () => api<MatchDto>(`/public/matches/${matchId}`), enabled: !!matchId });
  const album = useQuery({ queryKey: ["public-album", slug], queryFn: () => api<PublicAlbumDto>(`/public/albums/${slug}`) });
  const canBrowse = !!album.data?.guestBrowse;
  const [tab, setTab] = useState<"mine" | "all">(matchId ? "mine" : "all");
  const showAll = tab === "all" && canBrowse;

  const all = useInfiniteQuery({
    queryKey: ["public-photos", slug],
    queryFn: ({ pageParam }) => api<PublicPhotosDto>(`/public/albums/${slug}/photos${pageParam ? `?cursor=${pageParam}` : ""}`),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor,
    enabled: canBrowse,
  });

  const mine = useMemo(() => byTakenAt(match.data?.photos ?? []), [match.data]);
  const everyone = useMemo(() => all.data?.pages.flatMap((p) => p.photos) ?? [], [all.data]);
  const photos: GuestPhoto[] = showAll ? everyone : mine;
  const [open, setOpen] = useState<number | null>(null);
  // Display sizes from the API (s: grid tile, l: viewer), never the multi-megabyte original.
  const img = (id: string, size: "s" | "l") => `${API_URL}/api/public/photos/${id}/img?size=${size}${matchId ? `&m=${matchId}` : ""}`;

  // Viewer: warm the neighbours' large images so swiping feels instant.
  useEffect(() => {
    if (open === null) return;
    for (const i of [open - 1, open + 1, open + 2]) {
      const p = photos[i];
      if (p) new Image().src = img(p.id, "l");
    }
  }, [open, photos]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load the next page of "All photos" when the end of the grid scrolls into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !showAll) return;
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && all.hasNextPage && !all.isFetchingNextPage && all.fetchNextPage(), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [showAll, all]);

  if ((matchId && match.isLoading) || album.isLoading)
    return (
      <div className="grid min-h-dvh place-items-center bg-night">
        <Spinner />
      </div>
    );
  if ((matchId && !match.data) || !album.data || (!matchId && !canBrowse)) return <NotFound />;

  const total = match.data?.total ?? 0;
  const allTotal = all.data?.pages[0]?.total ?? album.data.photoCount;
  const downloadUrl = showAll ? `${API_URL}/api/public/albums/${slug}/download` : match.data && total > 0 ? `${API_URL}/api/public/matches/${match.data.id}/download` : null;

  return (
    <div className="flex min-h-dvh flex-col bg-night text-night-text">
      <header className="sticky top-0 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-night-line bg-night px-4 py-3 sm:px-6">
        <Link to={`/a/${slug}`} className="btn btn-md btn-night justify-self-start">
          <ChevronLeft className="size-4" /> {t("common.back")}
        </Link>
        <div className="text-center">
          <p className="font-[family-name:var(--font-display)] text-[20px] font-bold leading-tight">
            {showAll ? album.data.name : total ? t("guest.found", { count: total }) : t("guest.noMatches")}
          </p>
          <p className="text-xs text-night-muted">{showAll ? t("guest.photos", { count: allTotal }) : t("guest.foundBy")}</p>
        </div>
        {downloadUrl ? (
          <a href={downloadUrl} className="btn btn-md btn-primary justify-self-end">
            <Download className="size-4" /> <span className="hidden sm:inline">{t("guest.downloadAll")}</span>
          </a>
        ) : (
          <span />
        )}
      </header>

      <main className="flex-1 p-3 sm:p-5">
        {matchId && canBrowse && (
          <div className="mb-4 flex justify-center">
            <div className="flex items-center gap-1 rounded-xl bg-white/[0.06] p-0.5" role="tablist">
              {(
                [
                  ["mine", t("guest.tab.mine"), total],
                  ["all", t("guest.tab.all"), allTotal],
                ] as const
              ).map(([key, label, n]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => {
                    setTab(key);
                    setOpen(null);
                  }}
                  className={`btn btn-sm ${tab === key ? "bg-white/15 text-white" : "text-night-muted hover:text-white"}`}
                >
                  {label} <span className="tabular-nums opacity-60">{n}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {!showAll && total === 0 ? (
          <div className="fade-up mx-auto max-w-md px-6 py-24 text-center">
            <Mark dark className="mx-auto size-20" />
            <h1 className="mt-5 text-xl font-semibold">{t("guest.notFoundTitle")}</h1>
            <p className="mt-2 text-sm text-night-muted">{t("guest.notFoundBody")}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to={`/a/${slug}`} className="btn btn-md btn-white">
                {t("common.tryAgain")}
              </Link>
              {canBrowse && (
                <button onClick={() => setTab("all")} className="btn btn-md btn-night">
                  {t("guest.browseAll", { count: allTotal })}
                </button>
              )}
            </div>
          </div>
        ) : showAll && all.isLoading ? (
          <div className="grid place-items-center py-24">
            <Spinner />
          </div>
        ) : (
          <>
            {/* A dense grid of small squares (hundreds of photos stay light); tap one for the viewer. */}
            <div className="grid grid-cols-3 gap-1 px-1 sm:grid-cols-4 sm:gap-1.5 sm:px-4 md:grid-cols-6 lg:grid-cols-8">
              {photos.map((p, i) => (
                <button
                  key={p.id}
                  onClick={() => setOpen(i)}
                  className="focus-ring group relative aspect-square overflow-hidden rounded-[4px] bg-night-2 [content-visibility:auto] [contain-intrinsic-size:160px]"
                  aria-label={t("library.counter", { n: i + 1, total: photos.length })}
                >
                  <FadeImg src={img(p.id, "s")} alt="" loading="lazy" decoding="async" className="size-full object-cover duration-300 group-hover:scale-[1.04]" />
                </button>
              ))}
            </div>
            {showAll && <div ref={sentinel} className="grid h-16 place-items-center">{all.isFetchingNextPage && <Spinner />}</div>}
          </>
        )}
      </main>

      <footer className="flex items-center justify-center py-8">
        <Logo dark className="opacity-60" />
        <LanguageSwitcher dark className="ml-3" />
      </footer>

      {open !== null && (
        <Lightbox
          items={photos.map((p) => ({ ...p, src: img(p.id, "l"), thumb: img(p.id, "s") }))}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          renderPhoto={(p) => <ProgressivePhoto key={p.id} placeholder={p.thumbUrl} src={img(p.id, "l")} />}
          actions={(p) => (
            <a href={`${API_URL}/api/public/photos/${p.id}/download${showAll ? "" : `?m=${matchId}`}`} className="btn btn-sm btn-white">
              <Download className="size-3.5" /> {t("common.download")}
            </a>
          )}
        />
      )}
    </div>
  );
}

/** Shows the 800px thumbnail at once, then swaps in the 2048px version when it has loaded. */
function ProgressivePhoto({ placeholder, src }: { placeholder: string; src: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className="relative grid max-h-full max-w-full place-items-center">
      <img src={placeholder} alt="" className="max-h-full max-w-full select-none object-contain" draggable={false} />
      <img
        src={src}
        alt=""
        onLoad={() => setLoaded(true)}
        className={`absolute inset-0 m-auto max-h-full max-w-full select-none object-contain transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
        draggable={false}
      />
    </span>
  );
}

