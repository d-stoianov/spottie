import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, ChevronRight, ImageUp, Images, Settings2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { isUnlimited, type AlbumDto } from "@spottie/shared";
import { ImportPanel } from "@/components/ImportPanel";
import { CoverPicker } from "@/components/CoverPicker";
import { FadeImg } from "@/components/FadeImg";
import { ShareCard } from "@/components/ShareCard";
import { Uploader, type UploaderHandle } from "@/components/Uploader";
import { Button, ButtonLink, Card, CardHeader, Chip, ErrorNote, Input, Mark, PageSpinner, Progress, relativeDay, shortDate } from "@/components/ui";
import { api } from "@/lib/api";
import { fmt } from "@/i18n";
import { useAlbum, useMe, usePhotos } from "@/lib/queries";
import { DemoBanner } from "@/components/DemoBanner";

export function AlbumPage() {
  const { t } = useTranslation();
  const { id = "" } = useParams();
  const { data: album, isLoading, error } = useAlbum(id);
  const { data: me } = useMe();
  const [settings, setSettings] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const uploader = useRef<UploaderHandle>(null);

  if (isLoading || !me) return <PageSpinner />;
  if (!album) return <ErrorNote error={error ?? t("album.notFound")} />;

  const s = album.stats;
  const remaining = Math.max(0, me.limits.photosPerAlbum - (s.total - s.duplicates));

  return (
    <div className="space-y-6">
      <DemoBanner me={me} />
      {/* Banner: the album cover, which guests also see and the QR poster carries. */}
      <div className="peek relative flex min-h-60 flex-col justify-between overflow-hidden rounded-[28px] bg-night p-5 text-white sm:min-h-72 sm:p-7">
        {album.bannerUrl ? (
          <img src={album.bannerUrl} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <Mark dark className="absolute -bottom-6 right-10 size-40 opacity-90" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-night/90 via-night/35 to-night/10" />
        <nav className="relative flex items-center gap-1.5 text-[13px] text-white/75">
          <Link to="/albums" className="focus-ring rounded hover:text-white">
            {t("nav.albums")}
          </Link>
          <ChevronRight className="size-3.5" />
          <span className="truncate text-white">{album.name}</span>
        </nav>
        <div className="relative mt-10 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Chip tone="white">{t("albumTile.photos", { count: s.total, formatted: fmt.n(s.total) })}</Chip>
              {album.eventDate && <Chip tone="white">{shortDate(album.eventDate)}</Chip>}
              {album.eventDate && <Chip tone="white">{relativeDay(album.eventDate)}</Chip>}
            </div>
            <h1 className="text-4xl leading-[1.02] text-white sm:text-5xl">{album.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="white" onClick={() => setCoverOpen(true)}>
              <ImageUp className="size-4" /> {album.coverSource === "upload" || album.coverSource === "photo" ? t("cover.change") : t("cover.add")}
            </Button>
            <Button variant="night" onClick={() => setSettings((v) => !v)} aria-expanded={settings}>
              <Settings2 className="size-4" /> {t("album.settings")}
            </Button>
          </div>
        </div>
      </div>
      {coverOpen && <CoverPicker album={album} onClose={() => setCoverOpen(false)} />}

      {settings && <AlbumSettings album={album} onClose={() => setSettings(false)} />}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-3">
        <Overview album={album} limit={me.limits.photosPerAlbum} />
        <Uploader ref={uploader} albumId={album.id} remaining={remaining} />
        <div className="space-y-6">
          <ShareCard album={album} onChangeBanner={() => setCoverOpen(true)} />
        </div>
      </div>

      <ImportPanel albumId={album.id} me={me} />

      <PhotosPreview album={album} onUpload={() => uploader.current?.pick(false)} />
    </div>
  );
}

/** A glimpse of the album's photos; the library itself is its own page. */
function PhotosPreview({ album, onUpload }: { album: AlbumDto; onUpload: () => void }) {
  const { t } = useTranslation();
  const s = album.stats;
  const version = [s.total, s.ready, s.processing].join(".");
  const { data } = usePhotos(album.id, "all", "uploaded", 12, s.processing > 0, version);
  const photos = data?.photos ?? [];
  const to = `/albums/${album.id}/photos`;
  return (
    <Card className="p-6">
      <CardHeader title={t("library.title")} count={fmt.n(s.total)} action={photos.length > 0 ? <SeeAllLink to={to} /> : undefined} />
      {data && photos.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-canvas p-5">
          <p className="text-[15px] text-muted">{t("library.empty")}</p>
          <Button onClick={onUpload}>
            <ImageUp className="size-4" /> {t("library.uploadPhotos")}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {photos.map((p, i) => {
            const more = i === photos.length - 1 && s.total > photos.length;
            return (
              <Link key={p.id} to={to} className="focus-ring group relative aspect-square overflow-hidden rounded-xl bg-canvas">
                <FadeImg src={p.thumbUrl} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" />
                {more && (
                  <span className="absolute inset-0 grid place-items-center bg-night/65 font-[family-name:var(--font-display)] text-2xl font-bold text-white">
                    +{fmt.n(s.total - photos.length + 1)}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      )}
      {photos.length > 0 && (
        <ButtonLink to={to} variant="secondary" className="mt-4 w-full sm:w-auto">
          <Images className="size-4" /> {t("library.open")} <ArrowRight className="size-4" />
        </ButtonLink>
      )}
    </Card>
  );
}

function SeeAllLink({ to }: { to: string }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="focus-ring rounded text-sm font-semibold text-coral hover:text-primary-hover">
      {t("library.open")}
    </Link>
  );
}

function Overview({ album, limit }: { album: AlbumDto; limit: number }) {
  const { t } = useTranslation();
  const s = album.stats;
  const scanned = s.total ? Math.round(((s.total - s.processing) / s.total) * 100) : 0;
  return (
    <Card className="p-6">
      <CardHeader title={t("album.overview")} />
      <div className="tile-coral rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <span className="text-[15px] text-muted">{s.processing ? t("album.scanningPhotos", { count: s.processing }) : t("album.faceScan")}</span>
          <span className="text-[15px] tabular-nums text-muted">{s.total ? `${scanned}%` : "-"}</span>
        </div>
        <div className="mt-3">
          <Progress value={scanned} />
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {[
          [t("album.stat.photos"), fmt.n(s.total), isUnlimited(limit) ? t("album.stat.unlimited") : t("album.stat.ofLimit", { limit: fmt.n(limit) })],
          [t("album.stat.faces"), fmt.n(s.faces), t("album.stat.inPhotos", { count: s.ready })],
          [t("album.stat.searches"), fmt.n(album.matchCount), album.isPublic ? t("album.stat.linkActive") : t("album.stat.linkOff")],
          [t("album.stat.downloads"), fmt.n(album.downloadCount), t("album.stat.downloadsSub")],
          // Photos guests can't be found in, and why: concrete counts instead of a vague "issues" total.
          [
            t("album.stat.unsearchable"),
            fmt.n(s.noFaces + s.failed + s.flagged),
            [
              s.noFaces && t("album.stat.withoutFaces", { count: s.noFaces }),
              s.failed && t("album.stat.failed", { count: s.failed }),
              s.flagged && t("album.stat.hiddenNsfw", { count: s.flagged }),
              s.duplicates && t("album.stat.duplicates", { count: s.duplicates }),
            ]
              .filter(Boolean)
              .join(" · ") || t("album.stat.allSearchable"),
          ],
        ].map(([label, value, sub], i, all) => (
          <div key={label} className={`rounded-xl bg-canvas p-3.5 ${i === all.length - 1 && all.length % 2 ? "col-span-2" : ""}`}>
            <dt className="text-[13px] text-muted">{label}</dt>
            <dd className="mt-0.5 text-xl font-semibold tabular-nums">{value}</dd>
            <dd className="text-xs text-subtle">{sub}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function AlbumSettings({ album, onClose }: { album: AlbumDto; onClose: () => void }) {
  const [name, setName] = useState(album.name);
  const [isPublic, setIsPublic] = useState(album.isPublic);
  const [guestBrowse, setGuestBrowse] = useState(album.guestBrowse);
  const [threshold, setThreshold] = useState(album.matchThreshold);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: () => api(`/albums/${album.id}`, { method: "PATCH", json: { name, isPublic, guestBrowse, matchThreshold: threshold } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["album", album.id] });
      qc.invalidateQueries({ queryKey: ["albums"] });
      onClose();
    },
  });
  const { t } = useTranslation();
  const remove = useMutation({
    mutationFn: () => api(`/albums/${album.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["albums"] });
      navigate("/albums");
    },
  });

  return (
    <Card className="fade-up p-6">
      <CardHeader title={t("album.settings")} />
      <div className="grid gap-6 sm:grid-cols-2">
        <Input label={t("album.name")} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="flex items-center justify-between gap-4 rounded-xl bg-canvas px-4 py-3">
          <span>
            <span className="block text-[13px] font-medium">{t("album.linkActive")}</span>
            <span className="text-xs text-muted">{t("album.linkActiveHint")}</span>
          </span>
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
        </label>
        <label className="flex items-center justify-between gap-4 rounded-xl bg-canvas px-4 py-3">
          <span>
            <span className="block text-[13px] font-medium">{t("album.guestBrowse")}</span>
            <span className="text-xs text-muted">{t("album.guestBrowseHint")}</span>
          </span>
          <input type="checkbox" checked={guestBrowse} onChange={(e) => setGuestBrowse(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
        </label>
        <label className="block">
          <span className="flex justify-between text-[13px] font-medium">
            {t("album.strictness")} <span className="tabular-nums text-muted">{threshold.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={0.3}
            max={0.65}
            step={0.01}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
            className="mt-3 w-full accent-[var(--color-primary)]"
          />
          <span className="flex justify-between text-xs text-muted">
            <span>{t("album.moreResults")}</span>
            <span>{t("album.fewerFalse")}</span>
          </span>
        </label>
      </div>
      <div className="mt-4">
        <ErrorNote error={save.error ?? remove.error} />
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pt-5">
        {confirmDelete ? (
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
            <Trash2 className="size-4" /> {t("album.deleteAll")}
          </Button>
        ) : (
          <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
            {t("album.deleteAsk")}
          </Button>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            {t("album.saveChanges")}
          </Button>
        </div>
      </div>
    </Card>
  );
}
