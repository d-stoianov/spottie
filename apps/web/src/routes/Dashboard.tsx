import { AlertCircle, CheckCircle2, FileArchive, FolderOpen, Link2, Loader2, Plus, ScanFace } from "lucide-react";
import { Link } from "react-router";
import type { AlbumDto, MeDto } from "@spotme/shared";
import { AlbumTile } from "@/components/AlbumTile";
import { ButtonLink, Card, CardHeader, Chip, PageSpinner, SeeAll } from "@/components/ui";
import { useAlbums, useMe, useRecentImports, type RecentImport } from "@/lib/queries";

export function Dashboard() {
  const { data: albums, isLoading } = useAlbums();
  const { data: me } = useMe();
  if (isLoading || !me || !albums) return <PageSpinner />;

  if (albums.length === 0) {
    return (
      <Card className="mx-auto mt-10 max-w-lg p-10 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
          <ScanFace className="size-7" strokeWidth={1.75} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold">Create your first album</h1>
        <p className="mt-2 text-muted">Add the event photos, share one link, and every guest finds their photos with a selfie.</p>
        <ButtonLink to="/app/albums?new=1" className="mt-6">
          <Plus className="size-4" /> New Album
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
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr_minmax(320px,0.9fr)]">
      <Card className="p-6 xl:col-span-2">
        <CardHeader title="Your albums" count={albums.length} action={<SeeAll to="/app/albums" />} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {albums.slice(0, 3).map((a, i) => (
            <AlbumTile key={a.id} album={a} index={i} />
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <CardHeader title="Guest searches" />
        <SearchesDonut albums={albums} total={totals.searches} />
      </Card>

      <Card className="p-6">
        <CardHeader title="Library" />
        <dl className="grid grid-cols-2 gap-3">
          {[
            ["Photos", totals.photos],
            ["Faces indexed", totals.faces],
            ["Scanning now", totals.processing],
            ["Albums", albums.length],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl bg-canvas p-4">
              <dt className="text-[13px] text-muted">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{Number(value).toLocaleString()}</dd>
            </div>
          ))}
        </dl>
        <PlanUsage me={me} albums={albums} />
      </Card>

      <RecentImportsCard />

      <AlertsCard albums={albums} />
    </div>
  );
}

const donutColors = ["#5aa9f5", "#7fd3e8", "#f3a0dc", "#f7a26b", "#a99bff"];

function SearchesDonut({ albums, total }: { albums: AlbumDto[]; total: number }) {
  const top = [...albums].sort((a, b) => b.matchCount - a.matchCount).slice(0, 5);
  const r = 15.915;
  let offset = 25;
  return (
    <div className="flex items-center gap-6">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 42 42" className="size-full -rotate-0">
          <circle cx="21" cy="21" r={r} fill="none" stroke="#eef0f6" strokeWidth="6" />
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
                />
              );
              offset -= pct;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-3xl font-semibold tabular-nums">{total}</p>
            <p className="text-[13px] text-muted">searches</p>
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
  const biggest = Math.max(0, ...albums.map((a) => a.stats.total - a.stats.duplicates));
  const pct = Math.round((biggest / me.limits.photosPerAlbum) * 100);
  return (
    <div className="mt-5">
      <div className="mb-2 flex justify-between text-[13px] text-muted">
        <span>Largest album vs. plan</span>
        <span className="tabular-nums">
          {biggest.toLocaleString()} / {me.limits.photosPerAlbum.toLocaleString()}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-canvas">
        <div className={`h-full rounded-full ${pct > 90 ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

const sourceIcon = { ZIP: FileArchive, URLS: Link2, GOOGLE_DRIVE: FolderOpen };

function RecentImportsCard() {
  const { data: imports } = useRecentImports();
  return (
    <Card className="p-6">
      <CardHeader title="Recent imports" count={imports?.length ?? 0} />
      {!imports?.length ? (
        <p className="text-sm text-muted">Import a Google Drive folder, a zip, or a list of links from any album.</p>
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
  const Icon = sourceIcon[imp.source];
  const running = imp.status === "QUEUED" || imp.status === "RUNNING";
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-canvas text-muted">
        {running ? <Loader2 className="size-4 animate-spin text-primary" /> : <Icon className="size-4" strokeWidth={1.75} />}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[15px] text-ink">{imp.label ?? imp.source}</p>
        <p className="mt-0.5 text-[13px] text-muted">
          {imp.imported} imported{imp.total ? ` of ${imp.total}` : ""} ·{" "}
          <Link to={`/app/albums/${imp.albumId}`} className="focus-ring rounded">
            <Chip>{imp.albumName}</Chip>
          </Link>
        </p>
      </div>
    </li>
  );
}

function AlertsCard({ albums }: { albums: AlbumDto[] }) {
  const alerts: { ok?: boolean; text: string; album: AlbumDto }[] = [];
  for (const a of albums) {
    if (a.stats.failed) alerts.push({ text: `${a.stats.failed} photo${a.stats.failed === 1 ? "" : "s"} failed to process in`, album: a });
    if (a.stats.duplicates) alerts.push({ text: `${a.stats.duplicates} duplicate${a.stats.duplicates === 1 ? "" : "s"} skipped in`, album: a });
    if (!a.isPublic) alerts.push({ text: "Guest link is turned off for", album: a });
    if (a.stats.total && !a.stats.processing && !a.stats.failed) alerts.push({ ok: true, text: "Ready for guests:", album: a });
  }
  return (
    <Card className="p-6">
      <CardHeader title="Alerts" count={alerts.filter((a) => !a.ok).length} />
      {alerts.length === 0 ? (
        <p className="text-sm text-muted">Nothing needs your attention.</p>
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
                {al.text}{" "}
                <Link to={`/app/albums/${al.album.id}`} className="focus-ring rounded">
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
