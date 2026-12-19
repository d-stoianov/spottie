import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router";
import type { MeDto } from "@spottie/shared";
import { GoogleDriveLogo, GooglePhotosLogo } from "@spottie/ui";
import { Button, ButtonLink, ErrorNote, Input } from "./ui";
import { api } from "@/lib/api";
import { pickFromDrive } from "@/lib/drivePicker";
import { chooseFromDropbox, dropboxImports, prepareDropbox } from "@/lib/dropboxChooser";
import { siDropbox } from "simple-icons";
import { connectGoogle, DRIVE_SCOPE, PHOTOS_PICKER_SCOPE } from "@/lib/auth";
import { useScrollLock } from "@/lib/useScrollLock";

type Source = "drive" | "photos" | "dropbox";

/**
 * Top-bar "Import": pick Google Drive or Google Photos, and spottie creates a new album
 * (named after the Drive folder) and starts importing into it. ?import=drive|photos reopens
 * the dialog after connecting Google.
 */
export function QuickImport({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const requested = params.get("import");
  const [source, setSource] = useState<Source | null>(requested === "drive" || requested === "photos" ? requested : null);
  // Load the Dropbox Chooser while the menu is open, so clicking it can open Dropbox's popup at once.
  useEffect(() => {
    if (open && me.limits.imports) prepareDropbox().catch(() => {});
  }, [open, me.limits.imports]);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (requested !== "drive" && requested !== "photos") return;
    setSource(requested);
    setParams((p) => (p.delete("import"), p), { replace: true });
  }, [requested, setParams]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !menu.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => (document.removeEventListener("mousedown", close), document.removeEventListener("keydown", esc));
  }, [open]);

  const choose = (s: Source) => {
    setOpen(false);
    setSource(s);
  };

  return (
    <div ref={menu} className="relative">
      <button
        type="button"
        className="btn btn-md btn-secondary px-3 sm:px-4"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Download className="size-4" strokeWidth={2.25} /> <span className="max-sm:sr-only">{t("quickImport.button")}</span>
        <ChevronDown className={`size-4 text-muted transition-transform max-sm:hidden ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div role="menu" className="window absolute right-0 top-[calc(100%+8px)] z-40 w-64 p-1.5">
          {(
            [
              ["drive", GoogleDriveLogo, t("quickImport.drive"), t("quickImport.driveSub")],
              ["photos", GooglePhotosLogo, t("quickImport.photos"), t("quickImport.photosSub")],
              ["dropbox", DropboxLogo, t("quickImport.dropbox"), t("quickImport.dropboxSub")],
            ] as const
          ).map(([s, BrandLogo, label, sub]) => (
            <button key={s} role="menuitem" type="button" onClick={() => choose(s)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-canvas">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-white">
                <BrandLogo className="size-[18px]" />
              </span>
              <span className="leading-tight">
                <span className="block text-[14.5px] font-medium text-ink">{label}</span>
                <span className="block text-[12.5px] text-muted">{sub}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {source && <ImportDialog me={me} source={source} onClose={() => setSource(null)} />}
    </div>
  );
}

function ImportDialog({ me, source, onClose }: { me: MeDto; source: Source; onClose: () => void }) {
  const { t } = useTranslation();
  useScrollLock();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  if (source === "dropbox") return <DropboxDialog me={me} onClose={onClose} />;
  const drive = source === "drive";
  const connected = drive ? me.googleDriveConnected : me.googlePhotosConnected;
  const scope = drive ? DRIVE_SCOPE : PHOTOS_PICKER_SCOPE;
  const granted = { drive: me.googleDriveConnected, photos: me.googlePhotosConnected };

  let body;
  if (me.isAnonymous) {
    body = (
      <div className="space-y-4">
        <p className="text-[15px] text-muted">{t("imports.locked")}</p>
        <ButtonLink to="/sign-up">{t("common.createFreeAccount")}</ButtonLink>
      </div>
    );
  } else if (!me.googleEnabled) {
    body = <p className="text-[15px] text-muted">{t("imports.googleNotConfigured")}</p>;
  } else if (!connected) {
    body = (
      <div className="space-y-4">
        <p className="text-[15px] text-muted">{drive ? t("imports.driveConnectHint") : t("imports.photosConnectHint")}</p>
        <Button onClick={() => connectGoogle(scope, granted, `${window.location.pathname}?import=${source}`)}>
          {drive ? t("imports.connectDrive") : t("imports.connectPhotos")}
        </Button>
      </div>
    );
  } else {
    body = drive ? <DriveForm onClose={onClose} /> : <PhotosForm onClose={onClose} />;
  }

  return createPortal(
    <div className="overlay-in fixed inset-0 z-[90] grid place-items-center overflow-y-auto overscroll-contain bg-night/65 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={drive ? t("quickImport.driveTitle") : t("quickImport.photosTitle")} className="window modal-in w-full max-w-lg p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white">
              {drive ? <GoogleDriveLogo className="size-5" /> : <GooglePhotosLogo className="size-5" />}
            </span>
            <h2 className="text-[22px] leading-tight">{drive ? t("quickImport.driveTitle") : t("quickImport.photosTitle")}</h2>
          </div>
          <button onClick={onClose} className="btn btn-md btn-ghost size-9 p-0" aria-label={t("common.close")}>
            <X className="size-4" />
          </button>
        </div>
        {body}
      </div>
    </div>,
    document.body,
  );
}

/** After creating: refresh lists and open the new album, where the import shows its progress. */
function useOpenAlbum(onClose: () => void) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async (albumId: string) => {
    await qc.invalidateQueries({ queryKey: ["albums"] });
    await qc.invalidateQueries({ queryKey: ["imports", "recent"] });
    onClose();
    navigate(`/albums/${albumId}`);
  };
}

function DriveForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const openAlbum = useOpenAlbum(onClose);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const choose = async () => {
    setBusy(true);
    setError(null);
    try {
      const pick = await pickFromDrive(t("quickImport.drivePickerTitle"));
      if (!pick) return setBusy(false);
      const { albumId } = await api<{ albumId: string }>("/imports/new-album", {
        method: "POST",
        json: { source: "GOOGLE_DRIVE", ...pick, name: name.trim() || undefined },
      });
      await openAlbum(albumId);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">{t("quickImport.driveHelp")}</p>
      <Input label={t("quickImport.albumName")} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("quickImport.driveNamePlaceholder")} maxLength={120} />
      <ErrorNote error={error} />
      <Button className="w-full" onClick={choose} loading={busy}>
        {t("quickImport.driveChoose")}
      </Button>
    </div>
  );
}

function PhotosForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const openAlbum = useOpenAlbum(onClose);
  const [name, setName] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const pick = async () => {
    setError(null);
    // Open the window synchronously (popup blockers), then point it at Google's picker.
    const win = window.open("about:blank", "spottie-gphotos", "width=1100,height=760");
    try {
      const { sessionId, pickerUri } = await api<{ sessionId: string; pickerUri: string }>("/imports/google-photos/session", { method: "POST" });
      if (win) win.location.href = `${pickerUri}/autoclose`;
      else window.open(`${pickerUri}/autoclose`, "_blank");
      setWaiting(true);
      const deadline = Date.now() + 20 * 60_000;
      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 3000));
        const { ready } = await api<{ ready: boolean }>(`/imports/google-photos/session/${sessionId}`);
        if (ready) {
          const { albumId } = await api<{ albumId: string }>("/imports/new-album", {
            method: "POST",
            json: { source: "GOOGLE_PHOTOS", sessionId, name: name.trim() || undefined },
          });
          await openAlbum(albumId);
          return;
        }
      }
      throw new Error(t("imports.photosTimeout"));
    } catch (err) {
      win?.close();
      setError(err);
      setWaiting(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">{t("quickImport.photosHelp")}</p>
      <Input label={t("quickImport.albumName")} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("quickImport.albumNamePlaceholder")} maxLength={120} />
      <ErrorNote error={error} />
      <Button className="w-full" onClick={pick} loading={waiting}>
        {waiting ? t("imports.photosWaiting") : t("imports.photosChoose")}
      </Button>
    </div>
  );
}

function DropboxLogo({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d={siDropbox.path} fill={`#${siDropbox.hex}`} />
    </svg>
  );
}

function DropboxDialog({ me, onClose }: { me: MeDto; onClose: () => void }) {
  const { t } = useTranslation();
  useScrollLock();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return createPortal(
    <div className="overlay-in fixed inset-0 z-[90] grid place-items-center overflow-y-auto overscroll-contain bg-night/65 p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal aria-label={t("quickImport.dropboxTitle")} className="window modal-in w-full max-w-lg p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-line bg-white">
              <DropboxLogo />
            </span>
            <h2 className="text-[22px] leading-tight">{t("quickImport.dropboxTitle")}</h2>
          </div>
          <button onClick={onClose} className="btn btn-md btn-ghost size-9 p-0" aria-label={t("common.close")}>
            <X className="size-4" />
          </button>
        </div>
        {me.isAnonymous ? (
          <div className="space-y-4">
            <p className="text-[15px] text-muted">{t("imports.locked")}</p>
            <ButtonLink to="/sign-up">{t("common.createFreeAccount")}</ButtonLink>
          </div>
        ) : (
          <DropboxForm onClose={onClose} />
        )}
      </div>
    </div>,
    document.body,
  );
}

function DropboxForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const openAlbum = useOpenAlbum(onClose);
  const [name, setName] = useState("");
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
      const [first, ...rest] = dropboxImports(pick);
      if (!first) return;
      setBusy(true);
      // One folder picked: the album takes its name (unless one was typed).
      const albumName = name.trim() || (pick.folders.length === 1 && !pick.files.length ? pick.folders[0]!.name : undefined);
      const { albumId } = await api<{ albumId: string }>("/imports/new-album", { method: "POST", json: { source: "DROPBOX", ...first, name: albumName } });
      for (const sel of rest) await api(`/albums/${albumId}/imports`, { method: "POST", json: { source: "DROPBOX", ...sel } });
      await openAlbum(albumId);
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">{t("quickImport.dropboxHelp")}</p>
      <Input label={t("quickImport.albumName")} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("quickImport.driveNamePlaceholder")} maxLength={120} />
      <ErrorNote error={error} />
      <Button className="w-full" onClick={choose} loading={busy || (!ready && !error)} disabled={!ready}>
        {t("imports.dropboxChoose")}
      </Button>
    </div>
  );
}

