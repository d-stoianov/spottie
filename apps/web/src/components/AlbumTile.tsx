import { Link } from "react-router";
import type { AlbumDto } from "@spotme/shared";
import { Chip, Progress, relativeDay } from "./ui";

const tones = [
  ["tile-sky", "bg-[#5aa9f5]"],
  ["tile-cyan", "bg-[#2bb3a3]"],
  ["tile-pink", "bg-[#f07cc0]"],
  ["tile-violet", "bg-[#7d6bf5]"],
] as const;

/** Pastel progress tile (reference 01 "Upcoming Events"). Progress = share of photos scanned. */
export function AlbumTile({ album, index }: { album: AlbumDto; index: number }) {
  const [bg, bar] = tones[index % tones.length]!;
  const s = album.stats;
  const scanned = s.total ? Math.round(((s.total - s.processing) / s.total) * 100) : 0;
  const when = relativeDay(album.eventDate);
  return (
    <Link to={`/app/albums/${album.id}`} className={`focus-ring fade-up block rounded-2xl p-5 transition-transform hover:-translate-y-0.5 ${bg}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex -space-x-2">
          {album.coverUrl ? (
            <img src={album.coverUrl} alt="" className="size-10 rounded-full object-cover ring-2 ring-white" />
          ) : (
            <span className="size-10 rounded-full bg-white/70 ring-2 ring-white" />
          )}
        </div>
        <Chip tone="white">{when ?? `${album.matchCount} search${album.matchCount === 1 ? "" : "es"}`}</Chip>
      </div>
      <p className="mt-6 truncate text-[17px] font-semibold text-ink">{album.name}</p>
      <div className="mt-4 mb-2 flex justify-between text-[15px] text-muted">
        <span>{s.processing ? "Scanning" : `${s.total.toLocaleString()} photos`}</span>
        <span className="tabular-nums">{s.total ? `${scanned}%` : "Empty"}</span>
      </div>
      <Progress value={s.total ? scanned : 0} tone={bar} />
    </Link>
  );
}
