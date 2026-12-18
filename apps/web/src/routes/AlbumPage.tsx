import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Settings2, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { AlbumDto } from "@spotme/shared";
import { ImportPanel } from "@/components/ImportPanel";
import { PhotoLibrary } from "@/components/PhotoLibrary";
import { ShareCard } from "@/components/ShareCard";
import { Uploader, type UploaderHandle } from "@/components/Uploader";
import { Button, Card, CardHeader, Chip, ErrorNote, Input, PageSpinner, Progress, relativeDay, shortDate } from "@/components/ui";
import { api } from "@/lib/api";
import { useAlbum, useMe } from "@/lib/queries";

export function AlbumPage() {
  const { id = "" } = useParams();
  const { data: album, isLoading, error } = useAlbum(id);
  const { data: me } = useMe();
  const [settings, setSettings] = useState(false);
  const uploader = useRef<UploaderHandle>(null);

  if (isLoading || !me) return <PageSpinner />;
  if (!album) return <ErrorNote error={error ?? "Album not found"} />;

  const s = album.stats;
  const remaining = Math.max(0, me.limits.photosPerAlbum - (s.total - s.duplicates));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <nav className="mb-2 flex items-center gap-1.5 text-[13px] text-muted">
            <Link to="/app/albums" className="focus-ring rounded hover:text-ink">
              Albums
            </Link>
            <ChevronRight className="size-3.5" />
            <span className="text-ink">{album.name}</span>
          </nav>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold">{album.name}</h1>
            {album.eventDate && <Chip tone="muted">{shortDate(album.eventDate)}</Chip>}
            {album.eventDate && <Chip>{relativeDay(album.eventDate)}</Chip>}
          </div>
        </div>
        <Button variant="secondary" onClick={() => setSettings((v) => !v)}>
          <Settings2 className="size-4" /> Album settings
        </Button>
      </div>

      {settings && <AlbumSettings album={album} onClose={() => setSettings(false)} />}

      <div className="grid gap-6 xl:grid-cols-3">
        <Overview album={album} limit={me.limits.photosPerAlbum} />
        <Uploader ref={uploader} albumId={album.id} remaining={remaining} />
        <div className="space-y-6">
          <ShareCard slug={album.slug} name={album.name} isPublic={album.isPublic} />
        </div>
      </div>

      <ImportPanel albumId={album.id} me={me} />

      <PhotoLibrary album={album} onAddPhotos={(folder) => uploader.current?.pick(folder)} />
    </div>
  );
}

function Overview({ album, limit }: { album: AlbumDto; limit: number }) {
  const s = album.stats;
  const scanned = s.total ? Math.round(((s.total - s.processing) / s.total) * 100) : 0;
  return (
    <Card className="p-6">
      <CardHeader title="Overview" />
      <div className="tile-sky rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <span className="text-[15px] text-muted">{s.processing ? `Scanning ${s.processing.toLocaleString()} photos` : "Face scan"}</span>
          <span className="text-[15px] tabular-nums text-muted">{s.total ? `${scanned}%` : "-"}</span>
        </div>
        <div className="mt-3">
          <Progress value={scanned} />
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {[
          ["Photos", `${s.total.toLocaleString()}`, `of ${limit.toLocaleString()}`],
          ["Faces", s.faces.toLocaleString(), `in ${s.ready.toLocaleString()} photos`],
          ["Guest searches", album.matchCount.toLocaleString(), album.isPublic ? "link active" : "link off"],
          ["Issues", (s.failed + s.duplicates + s.noFaces).toLocaleString(), `${s.noFaces} without faces`],
        ].map(([label, value, sub]) => (
          <div key={label} className="rounded-xl bg-canvas p-3.5">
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
  const [threshold, setThreshold] = useState(album.matchThreshold);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const save = useMutation({
    mutationFn: () => api(`/albums/${album.id}`, { method: "PATCH", json: { name, isPublic, matchThreshold: threshold } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["album", album.id] });
      qc.invalidateQueries({ queryKey: ["albums"] });
      onClose();
    },
  });
  const remove = useMutation({
    mutationFn: () => api(`/albums/${album.id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["albums"] });
      navigate("/app/albums");
    },
  });

  return (
    <Card className="fade-up p-6">
      <CardHeader title="Album settings" />
      <div className="grid gap-6 lg:grid-cols-3">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="flex items-center justify-between gap-4 rounded-xl bg-canvas px-4 py-3">
          <span>
            <span className="block text-[13px] font-medium">Guest link active</span>
            <span className="text-xs text-muted">Turn off to stop new searches.</span>
          </span>
          <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="size-5 accent-[var(--color-primary)]" />
        </label>
        <label className="block">
          <span className="flex justify-between text-[13px] font-medium">
            Match strictness <span className="tabular-nums text-muted">{threshold.toFixed(2)}</span>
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
            <span>More results</span>
            <span>Fewer false matches</span>
          </span>
        </label>
      </div>
      <div className="mt-4">
        <ErrorNote error={save.error ?? remove.error} />
      </div>
      <div className="mt-5 flex flex-wrap justify-between gap-2 border-t border-line pt-5">
        {confirmDelete ? (
          <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
            <Trash2 className="size-4" /> Delete album and all photos
          </Button>
        ) : (
          <Button variant="ghost" className="text-danger" onClick={() => setConfirmDelete(true)}>
            Delete album…
          </Button>
        )}
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate()}>
            Save changes
          </Button>
        </div>
      </div>
    </Card>
  );
}
