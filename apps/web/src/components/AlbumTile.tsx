import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { AlbumDto } from "@spottie/shared";
import { fmt } from "@/i18n";
import { Chip, Progress, relativeDay } from "./ui";

const tones = [
  ["tile-coral", "bg-primary"],
  ["tile-navy", "bg-ink"],
  ["tile-peach", "bg-[#f7a26b]"],
  ["tile-sand", "bg-[#c08a63]"],
] as const;

/** Pastel progress tile (reference 01 "Upcoming Events"). Progress = share of photos scanned. */
export function AlbumTile({ album, index }: { album: AlbumDto; index: number }) {
  const { t } = useTranslation();
  const [bg, bar] = tones[index % tones.length]!;
  const s = album.stats;
  const scanned = s.total ? Math.round(((s.total - s.processing) / s.total) * 100) : 0;
  const when = relativeDay(album.eventDate);
  return (
    <Link to={`/app/albums/${album.id}`} className={`focus-ring lift block rounded-[var(--radius-card)] p-5 ${bg}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex -space-x-2">
          {album.coverUrl ? (
            <img src={album.coverUrl} alt="" className="size-10 rounded-full object-cover ring-2 ring-white" />
          ) : (
            <span className="size-10 rounded-full bg-white/70 ring-2 ring-white" />
          )}
        </div>
        <Chip tone="white">{when ?? t("albumTile.searches", { count: album.matchCount })}</Chip>
      </div>
      <p className="mt-6 truncate font-[family-name:var(--font-display)] text-[19px] font-bold leading-tight text-ink">{album.name}</p>
      <div className="mt-4 mb-2 flex justify-between text-[15px] text-muted">
        <span>{s.processing ? t("albumTile.scanning") : t("albumTile.photos", { count: s.total, formatted: fmt.n(s.total) })}</span>
        <span className="tabular-nums">{s.total ? `${scanned}%` : t("albumTile.empty")}</span>
      </div>
      <Progress value={s.total ? scanned : 0} tone={bar} />
    </Link>
  );
}
