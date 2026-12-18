import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Download } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import type { MatchDto } from "@spottie/shared";
import { LanguageSwitcher } from "@spottie/ui";
import { FadeImg } from "@/components/FadeImg";
import { JustifiedGrid } from "@/components/JustifiedGrid";
import { Lightbox } from "@/components/Lightbox";
import { Logo, Mark, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/urls";
import { NotFound } from "./NotFound";

/** Guest results in the dark library style (reference 02). */
export function GuestMatch() {
  const { t } = useTranslation();
  const { slug = "", matchId = "" } = useParams();
  const { data: match, isLoading } = useQuery({ queryKey: ["match", matchId], queryFn: () => api<MatchDto>(`/public/matches/${matchId}`) });
  const [open, setOpen] = useState<number | null>(null);
  const [byTime, setByTime] = useState(false);
  // "In order" follows the event: capture time, photos without one last, best match breaking ties.
  const photos = useMemo(() => {
    const list = match?.photos ?? [];
    if (!byTime) return list;
    const at = (iso: string | null) => (iso ? Date.parse(iso) : Infinity);
    return [...list].sort((a, b) => at(a.takenAt) - at(b.takenAt) || b.score - a.score);
  }, [match, byTime]);

  if (isLoading)
    return (
      <div className="grid min-h-dvh place-items-center bg-night">
        <Spinner />
      </div>
    );
  if (!match) return <NotFound />;

  return (
    <div className="min-h-dvh bg-night text-night-text">
      <header className="glass-dark sticky top-0 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-none px-4 py-3 shadow-none sm:px-6">
        <Link to={`/a/${slug}`} className="btn btn-md btn-night justify-self-start">
          <ChevronLeft className="size-4" /> {t("common.back")}
        </Link>
        <div className="text-center">
          <p className="font-[family-name:var(--font-display)] text-[20px] font-bold leading-tight">{match.total ? t("guest.found", { count: match.total }) : t("guest.noMatches")}</p>
          <p className="text-xs text-night-muted">{t("guest.foundBy")}</p>
        </div>
        {match.total > 0 ? (
          <a
            href={`${API_URL}/api/public/matches/${match.id}/download`}
            className="btn btn-md btn-primary justify-self-end"
          >
            <Download className="size-4" /> <span className="hidden sm:inline">{t("guest.downloadAll")}</span>
          </a>
        ) : (
          <span />
        )}
      </header>

      {match.total === 0 ? (
        <div className="fade-up mx-auto max-w-md px-6 py-24 text-center">
          <Mark dark className="mx-auto size-20" />
          <h1 className="mt-5 text-xl font-semibold">{t("guest.notFoundTitle")}</h1>
          <p className="mt-2 text-sm text-night-muted">{t("guest.notFoundBody")}</p>
          <Link to={`/a/${slug}`} className="btn btn-md btn-white mt-6">
            {t("common.tryAgain")}
          </Link>
        </div>
      ) : (
        <div className="p-3 sm:p-5">
          {match.total > 1 && (
            <div className="mb-3 flex justify-center">
              <div className="flex items-center gap-1 rounded-[10px] bg-white/[0.06] p-0.5" role="group" aria-label={t("guest.sort.label")}>
                {([false, true] as const).map((v) => (
                  <button
                    key={String(v)}
                    onClick={() => setByTime(v)}
                    aria-pressed={byTime === v}
                    className={`btn btn-sm ${byTime === v ? "bg-white/15 text-night-text" : "text-night-muted hover:text-night-text"}`}
                  >
                    {v ? t("guest.sort.inOrder") : t("guest.sort.bestMatch")}
                  </button>
                ))}
              </div>
            </div>
          )}
          <JustifiedGrid
            items={photos}
            rowHeight={240}
            render={(p, i) => (
              <button
                onClick={() => setOpen(i)}
                className="focus-ring group absolute inset-0 overflow-hidden rounded-md bg-night-2"
                aria-label={t("library.counter", { n: i + 1, total: photos.length })}
              >
                <FadeImg src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover duration-500 group-hover:scale-[1.03]" />
              </button>
            )}
          />
        </div>
      )}

      <footer className="flex items-center justify-center py-10">
        <Logo dark className="opacity-60" />
        <LanguageSwitcher dark className="ml-3" />
      </footer>

      {open !== null && (
        <Lightbox
          items={photos.map((p) => ({ ...p, src: p.url, thumb: p.thumbUrl }))}
          index={open}
          onIndex={setOpen}
          onClose={() => setOpen(null)}
          renderPhoto={(p) => (
            <img src={p.thumbUrl} srcSet={`${p.url} 2x`} alt="" className="max-h-full max-w-full select-none object-contain" draggable={false} />
          )}
          actions={(p) => (
            <a href={p.url} className="btn btn-sm btn-white">
              <Download className="size-3.5" /> {t("common.download")}
            </a>
          )}
        />
      )}
    </div>
  );
}
