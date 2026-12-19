import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle2, FileArchive, FolderOpen, Link2, Loader2, Plus } from "lucide-react";
import { Link } from "react-router";
import { isUnlimited, type AlbumDto, type MeDto } from "@spottie/shared";
import { AlbumTile } from "@/components/AlbumTile";
import { ButtonLink, Card, CardHeader, Chip, Mark, PageSpinner, SeeAll } from "@/components/ui";
import { fmt } from "@/i18n";
import { useCountUp } from "@/lib/useCountUp";

function CountUp({ value }: { value: number }) {
  return <>{fmt.n(useCountUp(value))}</>;
}
import { useAlbums, useMe, useRecentImports, type RecentImport } from "@/lib/queries";
import { StorageMeter } from "@/components/StorageMeter";
import { DemoBanner } from "@/components/DemoBanner";

export function Dashboard() {
  const { t } = useTranslation();
  const { data: albums, isLoading } = useAlbums();
  const { data: me } = useMe();
  if (isLoading || !me || !albums) return <PageSpinner />;

  if (albums.length === 0) {
    return (
      <Card className="mx-auto mt-10 max-w-lg p-10 text-center">
        <Mark className="mx-auto size-20" />
        <h1 className="mt-5 text-2xl font-semibold">{t("dashboard.firstTitle")}</h1>
        <p className="mt-2 text-muted">{t("dashboard.firstBody")}</p>
        <ButtonLink to="/albums?new=1" className="mt-6">
          <Plus className="size-4" /> {t("shell.newAlbum")}
        </ButtonLink>
      </Card>
    );
  }

  const totals = albums.reduce(
    (t, a) => ({
      photos: t.photos + a.stats.total,
      faces: t.faces + a.stats.faces,
      processing: t.processing + a.stats.processing,
      searches: t.searches + a.matchCount,
    }),
    { photos: 0, faces: 0, processing: 0, searches: 0 },
  );

  return (
    <div className="stagger grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[1fr_1fr_minmax(320px,0.9fr)]">
      <DemoBanner me={me} className="xl:col-span-3" />
      <Card className="p-6 xl:col-span-2">
        <CardHeader title={t("dashboard.yourAlbums")} count={albums.length} action={<SeeAll to="/albums" />} />
        <div className="stagger grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {albums.slice(0, 3).map((a, i) => (
            <AlbumTile key={a.id} album={a} index={i} />
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader title={t("dashboard.guestSearches")} />
        <SearchesDonut albums={albums} total={totals.searches} />
      </Card>

      <Card className="p-6">
        <CardHeader title={t("dashboard.library")} />
        <dl className="grid grid-cols-2 gap-3">
          {[
            [t("dashboard.stat.photos"), totals.photos],
            [t("dashboard.stat.faces"), totals.faces],
            [t("dashboard.stat.scanning"), totals.processing],
            [t("dashboard.stat.albums"), albums.length],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-canvas p-4">
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">
                <CountUp value={Number(value)} />
              </dd>
            </div>
          ))}
        </dl>
        <PlanUsage me={me} albums={albums} />
        <div className="mt-5">
          <StorageMeter me={me} />
        </div>
      </Card>

      <RecentImportsCard />

      <AlertsCard albums={albums} />
    </div>
  );
}

const donutColors = ["#ff6f61", "#0f1f3d", "#ffc7c0", "#f7a26b", "#5d6f99"];

function SearchesDonut({ albums, total }: { albums: AlbumDto[]; total: number }) {
  const { t } = useTranslation();
  const top = [...albums].sort((a, b) => b.matchCount - a.matchCount).slice(0, 5);
  const r = 15.915;
  let offset = 25;
  return (
    <div className="flex items-center gap-6">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 42 42" className="size-full -rotate-0">
          <circle cx="21" cy="21" r={r} fill="none" stroke="#f4ece8" strokeWidth="6" />
          {total > 0 &&
            top.map((a, i) => {
              const pct = (a.matchCount / total) * 100;
              const el = (
                <circle
                  key={a.id}
                  cx="21"
                  cy="21"
                  r={r}
                  fill="none"
                  stroke={donutColors[i]}
                  strokeWidth="6"
                  strokeDasharray={`${pct} ${100 - pct}`}
                  strokeDashoffset={offset}
                  className="transition-[stroke-dasharray] duration-700"
                />
              );
              offset -= pct;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-3xl font-semibold tabular-nums">
              <CountUp value={total} />
            </p>
            <p className="text-[13px] text-muted">{t("dashboard.searches")}</p>
          </div>
        </div>
      </div>
      <ul className="min-w-0 space-y-2.5 text-sm">
        {top.map((a, i) => (
          <li key={a.id} className="flex items-center gap-2 text-muted">
            <span className="size-2 shrink-0 rounded-full" style={{ background: donutColors[i] }} />
            <span className="truncate">{a.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanUsage({ me, albums }: { me: MeDto; albums: AlbumDto[] }) {
  const { t } = useTranslation();
  const biggest = Math.max(0, ...albums.map((a) => a.stats.total - a.stats.duplicates));
  if (isUnlimited(me.limits.photosPerAlbum)) return null;
  const pct = Math.round((biggest / me.limits.photosPerAlbum) * 100);
  return (
    <div className="mt-5">
      <div className="mb-2 flex justify-between text-[13px] text-muted">
        <span>{t("dashboard.planUsage")}</span>
        <span className="tabular-nums">
          {fmt.n(biggest)} / {fmt.n(me.limits.photosPerAlbum)}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
        <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

const sourceIcon = { ZIP: FileArchive, URLS: Link2, GOOGLE_DRIVE: FolderOpen, GOOGLE_PHOTOS: FolderOpen, DROPBOX: FolderOpen, ICLOUD: FolderOpen };

function RecentImportsCard() {
  const { t } = useTranslation();
  const { data: imports } = useRecentImports();
  return (
    <Card className="p-6">
      <CardHeader title={t("dashboard.recentImports")} count={imports?.length ?? 0} />
      {!imports?.length ? (
        <p className="text-sm text-muted">{t("dashboard.noImports")}</p>
      ) : (
        <ul className="space-y-4">
          {imports.map((i) => (
            <ImportItem key={i.id} imp={i} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function ImportItem({ imp }: { imp: RecentImport }) {
  const { t } = useTranslation();
  const Icon = sourceIcon[imp.source];
  const running = imp.status === "QUEUED" || imp.status === "RUNNING";
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-muted">
        {running ? <Loader2 className="size-4 animate-spin text-coral" /> : <Icon className="size-4" strokeWidth={1.75} />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[15px] text-ink">{imp.label ?? imp.source}</p>
        <p className="mt-0.5 text-[13px] text-muted">
          {imp.total ? t("imports.importedOf", { count: imp.imported, total: imp.total }) : t("imports.imported", { count: imp.imported })} ·{" "}
          <Link to={`/albums/${imp.albumId}`} className="focus-ring rounded">
            <Chip>{imp.albumName}</Chip>
          </Link>
        </p>
      </div>
    </li>
  );
}

function AlertsCard({ albums }: { albums: AlbumDto[] }) {
  const { t } = useTranslation();
  const alerts: { ok?: boolean; text: string; album: AlbumDto }[] = [];
  for (const a of albums) {
    if (a.stats.failed) alerts.push({ text: t("dashboard.alert.failed", { count: a.stats.failed }), album: a });
    if (a.stats.flagged) alerts.push({ text: t("dashboard.alert.flagged", { count: a.stats.flagged }), album: a });
    if (a.stats.duplicates) alerts.push({ text: t("dashboard.alert.duplicates", { count: a.stats.duplicates }), album: a });
    if (!a.isPublic) alerts.push({ text: t("dashboard.alert.linkOff"), album: a });
    if (a.stats.total && !a.stats.processing && !a.stats.failed) alerts.push({ ok: true, text: t("dashboard.alert.ready"), album: a });
  }
  return (
    <Card className="p-6">
      <CardHeader title={t("dashboard.alerts")} count={alerts.filter((a) => !a.ok).length} />
      {alerts.length === 0 ? (
        <p className="text-sm text-muted">{t("dashboard.noAlerts")}</p>
      ) : (
        <ul className="space-y-4">
          {alerts.slice(0, 6).map((al, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-ink">
              {al.ok ? (
                <CheckCircle2 className="mt-1 size-[18px] shrink-0 fill-ok text-white" />
              ) : (
                <AlertCircle className="mt-1 size-[18px] shrink-0 fill-danger text-white" />
              )}
              <span>
                {al.text}:{" "}
                <Link to={`/albums/${al.album.id}`} className="focus-ring rounded">
                  <Chip>{al.album.name}</Chip>
                </Link>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
