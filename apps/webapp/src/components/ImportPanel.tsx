import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileArchive, Link2, Loader2, XCircle } from "lucide-react";
import { siDropbox, siIcloud, type SimpleIcon } from "simple-icons";
import { GoogleDriveLogo, GooglePhotosLogo } from "@spottie/ui";
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent } from "react";
import type { ImportDto, MeDto } from "@spottie/shared";
import { pickFromDrive } from "@/lib/drivePicker";
import { chooseFromDropbox, dropboxImports, prepareDropbox } from "@/lib/dropboxChooser";
import { formatBytes, usePhotoUpload } from "@/lib/upload";
import { filesFromDrop, TooLargeNote } from "./Uploader";
import { MoreStorage, StorageFullCta } from "./StorageMeter";
import { api, putWithProgress } from "@/lib/api";
import { connectGoogle, DRIVE_SCOPE, PHOTOS_PICKER_SCOPE } from "@/lib/auth";
import { useAlbum, useImports, useMe } from "@/lib/queries";
import { fmt } from "@/i18n";
import { Link } from "react-router";
import { ButtonLink, Button, Card, CardHeader, ErrorNote, Input } from "./ui";
import { PHOTO_FILE_ACCEPT, PLAN_LIMITS, PLAN_PRICING } from "@spottie/shared";

type Tab = "drive" | "gphotos" | "dropbox" | "icloud" | "zip" | "links";

function Brand({ icon }: { icon: SimpleIcon }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path d={icon.path} fill={`#${icon.hex}`} />
    </svg>
  );
}

export function ImportPanel({ albumId, me }: { albumId: string; me: MeDto }) {
  const [tab, setTab] = useState<Tab>("drive");
  const { data: imports } = useImports(albumId);
  const qc = useQueryClient();
  const { t } = useTranslation();
  // Sliding highlight behind the active tab.
  const tabsRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const box = tabsRef.current;
    if (!box) return;
    const measure = () => {
      const el = box.querySelector<HTMLElement>(`[data-tab="${tab}"]`);
      if (el) setIndicator({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [tab, me.limits.imports]);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["imports", albumId] });
    qc.invalidateQueries({ queryKey: ["album", albumId] });
  };

  if (!me.limits.imports) {
    return (
      <Card className="p-6">
        <CardHeader title={t("imports.title")} />
        <p className="text-[15px] text-muted">{t("imports.locked")}</p>
        <ButtonLink to="/sign-up" className="mt-5">
          {t("common.createFreeAccount")}
        </ButtonLink>
      </Card>
    );
  }

  const tabs: [Tab, React.ReactNode][] = [
    ["drive", <GoogleDriveLogo className="size-4" />],
    ["gphotos", <GooglePhotosLogo className="size-4" />],
    ["dropbox", <Brand icon={siDropbox} />],
    ["icloud", <Brand icon={siIcloud} />],
    ["zip", <FileArchive className="size-4" />],
    ["links", <Link2 className="size-4" />],
  ];

  return (
    <Card className="p-6">
      <CardHeader title={t("imports.title")} />
      <div ref={tabsRef} className="relative mb-5 grid grid-cols-3 gap-1 rounded-xl bg-canvas p-1 text-[13px] lg:grid-cols-6">
        {indicator && (
          <span
            aria-hidden
            className="absolute left-0 top-0 rounded-lg bg-white shadow-[0_1px_2px_rgb(15_31_61/0.08),0_0_0_1px_rgb(15_31_61/0.04)] transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
            style={{ width: indicator.w, height: indicator.h, transform: `translate(${indicator.x}px, ${indicator.y}px)` }}
          />
        )}
        {tabs.map(([key, icon]) => (
          <button
            key={key}
            data-tab={key}
            onClick={() => setTab(key)}
            className={`focus-ring relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 font-medium transition-colors duration-200 ${
              tab === key ? "text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {icon} {t(`imports.tabs.${key}`)}
          </button>
        ))}
      </div>
      <div key={tab} className="page-in">
      {tab === "drive" && <DriveImport albumId={albumId} me={me} onDone={refresh} />}
      {tab === "gphotos" && <GooglePhotosImport albumId={albumId} me={me} onDone={refresh} />}
      {tab === "dropbox" && <DropboxImport albumId={albumId} onDone={refresh} />}
      {tab === "icloud" && <ApplePhotosImport albumId={albumId} onDone={refresh} />}
      {tab === "zip" && <ZipImport albumId={albumId} me={me} onDone={refresh} />}
      {tab === "links" && <LinksImport albumId={albumId} onDone={refresh} />}
      </div>
      {imports && imports.length > 0 && (
        <ul className="mt-5 divide-y divide-line border-t border-line">
          {imports.slice(0, 5).map((i) => (
            <ImportRow key={i.id} imp={i} tier={me.tier} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function ImportRow({ imp, tier }: { imp: ImportDto; tier: MeDto["tier"] }) {
  const { t } = useTranslation();
  // The album was full: what fit was imported, the rest skipped (PHOTO_LIMIT_REACHED:<limit> from the API).
  const limitHit = imp.error?.startsWith("PHOTO_LIMIT_REACHED:") ? imp.error.split(":")[1] : null;
  const storageFull = imp.error === "STORAGE_FULL";
  const { data: me } = useMe();
  const running = imp.status === "QUEUED" || imp.status === "RUNNING";
  const done = imp.imported + imp.skipped + imp.failed;
  return (
    <li className="flex items-center gap-3 py-2.5 text-sm">
      {running ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-coral" />
      ) : imp.status === "FAILED" ? (
        <XCircle className="size-4 shrink-0 text-red-600" />
      ) : (
        <CheckCircle2 className="size-4 shrink-0 text-ok" />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{imp.label ?? imp.source}</p>
        <p className="truncate text-xs text-muted">
          {imp.status === "QUEUED"
            ? t("imports.waiting")
            : [
                imp.total ? t("imports.importedOf", { count: imp.imported, total: imp.total }) : t("imports.imported", { count: imp.imported }),
                imp.skipped ? t("imports.skipped", { count: imp.skipped }) : null,
                imp.failed ? t("imports.failed", { count: imp.failed }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
          {imp.error && !limitHit && !storageFull ? ` · ${imp.error}` : ""}
        </p>
        {storageFull && (
          <div className="mt-0.5 text-xs text-danger">
            <p>{t("storage.importFull")}</p>
            {me && <MoreStorage me={me} />}
          </div>
        )}
        {limitHit && (
          <p className="mt-0.5 text-xs text-danger">
            {t("imports.limitReached", { count: imp.skipped, limit: fmt.n(Number(limitHit)) })}{" "}
            {tier !== "PRO" && (
              <Link to="/settings?upgrade=pro" className="font-medium underline">
                {t("imports.upgradeForMore")}
              </Link>
            )}
          </p>
        )}
      </div>
      {running && imp.total > 0 && <span className="tabular-nums text-xs text-muted">{Math.round((done / imp.total) * 100)}%</span>}
    </li>
  );
}

function DriveImport({ albumId, me, onDone }: { albumId: string; me: MeDto; onDone: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!me.googleEnabled) return <p className="text-sm text-muted">{t("imports.googleNotConfigured")}</p>;
  if (!me.googleDriveConnected) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">{t("imports.driveConnectHint")}</p>
        <Button variant="secondary" onClick={() => connectGoogle(DRIVE_SCOPE, { drive: me.googleDriveConnected, photos: me.googlePhotosConnected })}>
          {t("imports.connectDrive")}
        </Button>
      </div>
    );
  }
  const choose = async () => {
    setBusy(true);
    setError(null);
    try {
      const pick = await pickFromDrive(t("quickImport.drivePickerTitle"));
      if (pick) {
        await api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "GOOGLE_DRIVE", ...pick } });
        onDone();
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t("imports.drivePickHelp")}</p>
      <ErrorNote error={error} />
      <Button onClick={choose} loading={busy}>
        {t("quickImport.driveChoose")}
      </Button>
    </div>
  );
}

function ZipImport({ albumId, me, onDone }: { albumId: string; me: MeDto; onDone: () => void }) {
  const { t } = useTranslation();
  const { data: album } = useAlbum(albumId);
  const room = album ? Math.max(0, me.limits.photosPerAlbum - (album.stats.total - album.stats.duplicates)) : null;
  const input = useRef<HTMLInputElement>(null);
  const [pct, setPct] = useState<number | null>(null);
  const run = useMutation({
    mutationFn: async (file: File) => {
      const target = await api<{ key: string; url: string; headers: Record<string, string> }>(`/albums/${albumId}/imports/zip-upload`, {
        method: "POST",
        json: { name: file.name, size: file.size },
      });
      setPct(0);
      await putWithProgress(target.url, file, target.headers, (loaded) => setPct(Math.round((loaded / file.size) * 100)));
      await api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "ZIP", key: target.key, name: file.name } });
    },
    onSettled: () => setPct(null),
    onSuccess: onDone,
  });
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t("imports.zipHelp")}</p>
      {room !== null && (
        <p className="text-sm text-muted">
          {t("imports.zipRoom", { count: room })}{" "}
          {me.tier === "PRO" ? (
            <a href="mailto:support@spottie.co?subject=spottie%20extra%20storage" className="font-medium text-ink underline">
              {t("imports.moreSpace", { price: fmt.eur(PLAN_PRICING.EXTRA_STORAGE.eurPerMonth) })}
            </a>
          ) : (
            <Link to="/settings?upgrade=pro" className="font-medium text-ink underline">
              {t("imports.upgradeForLimit", { limit: fmt.n(PLAN_LIMITS.PRO.photosPerAlbum) })}
            </Link>
          )}
        </p>
      )}
      <input ref={input} type="file" accept=".zip,application/zip" hidden onChange={(e) => e.target.files?.[0] && run.mutate(e.target.files[0])} />
      <ErrorNote error={run.error} />
      <Button variant="secondary" loading={run.isPending} onClick={() => input.current?.click()}>
        {pct !== null ? t("imports.uploadingPct", { pct }) : t("imports.chooseZip")}
      </Button>
    </div>
  );
}

function LinksImport({ albumId, onDone }: { albumId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const urls = text.split(/\s+/).filter((u) => /^https?:\/\//.test(u));
  const run = useMutation({
    mutationFn: () => api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "URLS", urls } }),
    onSuccess: () => {
      setText("");
      onDone();
    },
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        run.mutate();
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder={`${t("imports.linksPlaceholder")}\nhttps://example.com/photo-001.jpg`}
        className="focus-ring w-full rounded-xl border border-line bg-white p-3 font-mono text-[13px] placeholder:text-muted/70"
      />
      <ErrorNote error={run.error} />
      <Button type="submit" loading={run.isPending} disabled={!urls.length}>
        {urls.length ? t("imports.importLinks", { count: urls.length }) : t("imports.importLinksEmpty")}
      </Button>
    </form>
  );
}

/** Dropbox's own Chooser (folder or photos); pasting a shared link stays as a fallback. */
function DropboxImport({ albumId, onDone }: { albumId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    prepareDropbox().then(() => setReady(true), setError);
  }, []);
  const choose = async () => {
    setError(null);
    try {
      const pick = await chooseFromDropbox();
      if (!pick) return;
      setBusy(true);
      for (const sel of dropboxImports(pick)) await api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "DROPBOX", ...sel } });
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t("imports.dropboxPickHelp")}</p>
      <ErrorNote error={error} />
      <Button onClick={choose} loading={busy || (!ready && !error)} disabled={!ready}>
        {t("imports.dropboxChoose")}
      </Button>
      <details className="group pt-1">
        <summary className="cursor-pointer select-none text-[13px] font-medium text-muted hover:text-ink">{t("imports.orPasteLink")}</summary>
        <div className="pt-3">
          <LinkImport albumId={albumId} source="DROPBOX" onDone={onDone} help={t("imports.dropboxHelp")} placeholder="https://www.dropbox.com/scl/fo/…" />
        </div>
      </details>
    </div>
  );
}

/**
 * iCloud has no public web API. On iPhone/iPad the file input opens Apple's own Photos picker
 * (the whole iCloud Photos library); on a Mac, the file dialog with Photos in its sidebar.
 * Shared-album links remain as a fallback.
 */
function ApplePhotosImport({ albumId, onDone }: { albumId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const { state, upload } = usePhotoUpload(albumId);
  const pct = state.bytesTotal ? Math.round((state.bytesDone / state.bytesTotal) * 100) : 0;
  // Browsers on a Mac can't open the Photos library (the file window shows Finder only), but photos
  // dragged out of the Photos app arrive as files, iCloud Photos included. iPadOS also says "Macintosh".
  const mac = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints < 2;
  const [over, setOver] = useState(false);
  const drop = async (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = (await filesFromDrop(e)).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (files.length) {
      await upload(files);
      onDone();
    }
  };
  return (
    <div
      className={`space-y-3 ${mac ? `rounded-2xl border-2 border-dashed p-4 transition-colors ${over ? "border-primary bg-primary-soft" : "border-line"}` : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <p className="text-sm text-muted">{mac ? t("imports.appleMacHelp") : t("imports.appleHelp")}</p>
      <input
        ref={input}
        type="file"
        multiple
        accept={PHOTO_FILE_ACCEPT}
        hidden
        onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) {
            await upload(files);
            onDone();
          }
        }}
      />
      {state.active ? (
        <div className="space-y-2 rounded-xl bg-canvas p-3">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-medium">{t("upload.uploading", { done: state.done, total: state.total })}</span>
            <span className="tabular-nums text-muted">
              {formatBytes(state.bytesDone)} / {formatBytes(state.bytesTotal)}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white">
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-[13px] text-muted">{t("upload.keepOpen")}</p>
        </div>
      ) : (
        <>
          <TooLargeNote count={state.tooLarge} />
          {!!state.error && <ErrorNote error={state.error} />}
          <StorageFullCta error={state.error} />
          {state.total > 0 && <p className="text-[13px] text-muted">{t("upload.uploaded", { count: state.done })}</p>}
          <Button onClick={() => input.current?.click()}>{t("imports.appleChoose")}</Button>
        </>
      )}
      <details className="pt-1">
        <summary className="cursor-pointer select-none text-[13px] font-medium text-muted hover:text-ink">{t("imports.icloudLinkToggle")}</summary>
        <div className="pt-3">
          <LinkImport albumId={albumId} source="ICLOUD" onDone={onDone} help={t("imports.icloudHelp")} placeholder="https://www.icloud.com/sharedalbum/#…" />
        </div>
      </details>
    </div>
  );
}

function LinkImport({
  albumId,
  source,
  help,
  placeholder,
  onDone,
}: {
  albumId: string;
  source: "DROPBOX" | "ICLOUD";
  help: string;
  placeholder: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [url, setUrl] = useState("");
  const start = useMutation({
    mutationFn: () => api(`/albums/${albumId}/imports`, { method: "POST", json: { source, url: url.trim() } }),
    onSuccess: () => {
      setUrl("");
      onDone();
    },
  });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        start.mutate();
      }}
    >
      <p className="text-sm text-muted">{help}</p>
      <Input placeholder={placeholder} value={url} onChange={(e) => setUrl(e.target.value)} />
      <ErrorNote error={start.error} />
      <Button type="submit" loading={start.isPending} disabled={!url.trim()}>
        {t("imports.import")}
      </Button>
    </form>
  );
}

function GooglePhotosImport({ albumId, me, onDone }: { albumId: string; me: MeDto; onDone: () => void }) {
  const { t } = useTranslation();
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  if (!me.googleEnabled) return <p className="text-sm text-muted">{t("imports.googleNotConfigured")}</p>;
  if (!me.googlePhotosConnected) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted">{t("imports.photosConnectHint")}</p>
        <Button variant="secondary" onClick={() => connectGoogle(PHOTOS_PICKER_SCOPE, { drive: me.googleDriveConnected, photos: false })}>
          {t("imports.connectPhotos")}
        </Button>
      </div>
    );
  }

  const pick = async () => {
    setError(null);
    // Open the window synchronously (popup blockers), then point it at the picker.
    const win = window.open("about:blank", "spottie-gphotos", "width=1100,height=760");
    try {
      const { sessionId, pickerUri } = await api<{ sessionId: string; pickerUri: string }>(`/albums/${albumId}/imports/google-photos/session`, { method: "POST" });
      if (win) win.location.href = `${pickerUri}/autoclose`;
      else window.open(`${pickerUri}/autoclose`, "_blank");
      setWaiting(true);
      const deadline = Date.now() + 20 * 60_000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3000));
        const { ready } = await api<{ ready: boolean }>(`/albums/${albumId}/imports/google-photos/session/${sessionId}`);
        if (ready) {
          await api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "GOOGLE_PHOTOS", sessionId } });
          onDone();
          return;
        }
      }
      throw new Error(t("imports.photosTimeout"));
    } catch (e) {
      win?.close();
      setError(e);
    } finally {
      setWaiting(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">{t("imports.photosHelp")}</p>
      <ErrorNote error={error} />
      <Button onClick={pick} loading={waiting}>
        {waiting ? t("imports.photosWaiting") : t("imports.photosChoose")}
      </Button>
    </div>
  );
}
