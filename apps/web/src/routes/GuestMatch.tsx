import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Download, ScanFace, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { MatchDto, MatchPhotoDto } from "@spotme/shared";
import { Logo, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { NotFound } from "./NotFound";

/** Guest results in the dark library style (reference 02). */
export function GuestMatch() {
  const { slug = "", matchId = "" } = useParams();
  const { data: match, isLoading } = useQuery({ queryKey: ["match", matchId], queryFn: () => api<MatchDto>(`/public/matches/${matchId}`) });
  const [open, setOpen] = useState<MatchPhotoDto | null>(null);

  if (isLoading)
    return (
      <div className="grid min-h-dvh place-items-center bg-night">
        <Spinner />
      </div>
    );
  if (!match) return <NotFound />;

  return (
    <div className="min-h-dvh bg-night text-night-text">
      <header className="sticky top-0 z-20 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-night-line bg-night/95 px-4 py-3.5 backdrop-blur sm:px-6">
        <Link to={`/a/${slug}`} className="focus-ring inline-flex h-9 items-center gap-1 justify-self-start rounded-lg bg-night-2 px-3 text-sm font-medium hover:bg-night-3">
          <ChevronLeft className="size-4" /> Back
        </Link>
        <div className="text-center">
          <p className="text-[17px] font-semibold">{match.total ? `You're in ${match.total} photo${match.total === 1 ? "" : "s"}` : "No matches"}</p>
          <p className="text-xs text-night-muted">Found by your selfie</p>
        </div>
        {match.total > 0 ? (
          <a
            href={`/api/public/matches/${match.id}/download`}
            className="focus-ring inline-flex h-9 items-center gap-2 justify-self-end rounded-lg bg-white px-3.5 text-sm font-medium text-night hover:bg-white/90"
          >
            <Download className="size-4" /> <span className="hidden sm:inline">Download all</span>
          </a>
        ) : (
          <span />
        )}
      </header>

      {match.total === 0 ? (
        <div className="fade-up mx-auto max-w-md px-6 py-24 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-night-2 text-night-muted">
            <ScanFace className="size-7" strokeWidth={1.75} />
          </span>
          <h1 className="mt-5 text-xl font-semibold">We couldn't find you yet</h1>
          <p className="mt-2 text-sm text-night-muted">Try a selfie facing the camera in good light. Photos may still be uploading, so check back later.</p>
          <Link to={`/a/${slug}`} className="focus-ring mt-6 inline-flex h-10 items-center rounded-lg bg-white px-4 text-sm font-medium text-night">
            Try again
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-4 sm:p-6 lg:grid-cols-4 2xl:grid-cols-5">
          {match.photos.map((p, i) => (
            <button
              key={p.id}
              onClick={() => setOpen(p)}
              className="focus-ring fade-up aspect-square overflow-hidden rounded-lg bg-night-2"
              style={{ animationDelay: `${Math.min(i, 15) * 30}ms` }}
            >
              <img src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover transition-opacity hover:opacity-90" />
            </button>
          ))}
        </div>
      )}

      <footer className="flex justify-center py-10">
        <Logo dark className="opacity-60" />
      </footer>

      {open && <Viewer photo={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Viewer({ photo, onClose }: { photo: MatchPhotoDto; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal>
      <div className="flex justify-end gap-2 p-4" onClick={(e) => e.stopPropagation()}>
        <a href={photo.url} className="focus-ring inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-sm font-medium text-night">
          <Download className="size-4" /> Download
        </a>
        <button onClick={onClose} className="focus-ring grid size-9 place-items-center rounded-lg bg-night-2 text-night-text" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4 pt-0">
        <img src={photo.thumbUrl} srcSet={`${photo.url} 2x`} alt="" className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
      </div>
    </div>
  );
}
