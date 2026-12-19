import { useTranslation } from "react-i18next";
import { UploadCloud } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type DragEvent, type Ref } from "react";
import { createPortal } from "react-dom";
import { usePhotoUpload } from "@/lib/upload";
import { UploadProgress } from "./UploadProgress";
import { Button, Card, CardHeader, ErrorNote } from "./ui";
import { PHOTO_FILE_ACCEPT, PLAN_LIMITS, isUnlimited } from "@spottie/shared";
import { Link } from "react-router";
import { useMe } from "@/lib/queries";
import { StorageFullCta } from "./StorageMeter";

export interface UploaderHandle {
  pick: (folder: boolean) => void;
}

export async function filesFromDrop(e: DragEvent | globalThis.DragEvent): Promise<File[]> {
  // Walk dropped folders too (webkitGetAsEntry), not just loose files.
  if (!e.dataTransfer) return [];
  const entries = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean) as FileSystemEntry[];
  if (!entries.length) return [...e.dataTransfer.files];
  const out: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      out.push(await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej)));
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      let batch: FileSystemEntry[];
      do {
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for (const child of batch) await walk(child);
      } while (batch.length);
    }
  };
  for (const entry of entries) await walk(entry);
  return out;
}

/** "2 photos over 10 MB were left out", with an upgrade link below Pro's bigger limit. */
export function TooLargeNote({ count }: { count: number }) {
  const { t } = useTranslation();
  const { data: me } = useMe();
  if (!count || !me) return null;
  return (
    <p className="mt-3 text-[13px] text-danger">
      {t("upload.tooLarge", { count, mb: me.limits.maxPhotoMb })}{" "}
      {me.tier !== "PRO" && (
        <Link to="/settings?upgrade=pro" className="font-medium underline">
          {t("upload.upgradeForSize", { mb: PLAN_LIMITS.PRO.maxPhotoMb })}
        </Link>
      )}
    </p>
  );
}

export function Uploader({ albumId, remaining, ref }: { albumId: string; remaining: number; ref?: Ref<UploaderHandle> }) {
  const { t } = useTranslation();
  const { state, upload, cancel, retry } = usePhotoUpload(albumId);
  const { data: me } = useMe();
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const pageDrop = usePageDrop(upload, !state.active);

  useImperativeHandle(ref, () => ({ pick: (f) => (f ? folder : input).current?.click() }), []);

  return (
    <Card className="p-6">
      <CardHeader title={t("upload.title")} action={isUnlimited(remaining) ? undefined : <span className="text-[13px] text-muted">{t("upload.leftOnPlan", { count: remaining })}</span>} />
      <input ref={input} type="file" multiple accept={PHOTO_FILE_ACCEPT} hidden onChange={(e) => upload([...(e.target.files ?? [])])} />
      <input ref={folder} type="file" hidden {...{ webkitdirectory: "" }} onChange={(e) => upload([...(e.target.files ?? [])])} />
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setOver(false);
          upload(await filesFromDrop(e));
        }}
        className={`rounded-2xl border-2 border-dashed p-6 transition-colors ${over ? "border-primary bg-primary-soft" : "border-line bg-canvas/60"}`}
      >
        {state.active ? (
          <UploadProgress state={state} onCancel={cancel} onRetry={retry} />
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-white text-coral shadow-sm">
              <UploadCloud className="size-6" strokeWidth={1.75} />
            </span>
            <div>
              <p className="font-medium">{t("upload.dropHere")}</p>
              <p className="text-[13px] text-muted">{t("upload.formats", { mb: me?.limits.maxPhotoMb ?? PLAN_LIMITS.FREE.maxPhotoMb })}</p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => folder.current?.click()}>
                {t("upload.folder")}
              </Button>
              <Button onClick={() => input.current?.click()}>{t("upload.addPhotos")}</Button>
            </div>
          </div>
        )}
      </div>
      {!state.active && state.items.length > 0 && (
        <div className="mt-4">
          <UploadProgress state={state} onCancel={cancel} onRetry={retry} />
        </div>
      )}
      <TooLargeNote count={state.tooLarge} />
      {!!state.error && (
        <div className="mt-3">
          <ErrorNote error={state.error} />
          <StorageFullCta error={state.error} />
        </div>
      )}
      {pageDrop}
    </Card>
  );
}

/**
 * Files dragged anywhere over the page (not just onto the drop box) light up a full-window target, so a
 * drop from Finder or the Photos app always lands.
 */
function usePageDrop(upload: (files: File[]) => void, enabled: boolean) {
  const { t } = useTranslation();
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let depth = 0;
    const hasFiles = (e: globalThis.DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const enter = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setActive(true);
    };
    const leave = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setActive(false);
    };
    const over = (e: globalThis.DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = async (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      depth = 0;
      setActive(false);
      // A drop on another drop box (the card's own, an import panel) is handled there.
      if (e.defaultPrevented) return;
      e.preventDefault();
      upload(await filesFromDrop(e));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      setActive(false);
    };
  }, [enabled, upload]);
  if (!active) return null;
  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-ink/40 p-6 backdrop-blur-sm [animation:overlay-in_0.15s_ease-out]">
      <div className="modal-in flex flex-col items-center gap-3 rounded-[28px] border-2 border-dashed border-primary bg-white px-12 py-10 text-center shadow-2xl">
        <span className="drop-pulse grid size-16 place-items-center rounded-2xl bg-primary-soft text-coral">
          <UploadCloud className="size-8" strokeWidth={1.75} />
        </span>
        <p className="font-[family-name:var(--font-display)] text-xl font-bold">{t("upload.dropAnywhere")}</p>
        <p className="text-[13px] text-muted">{t("upload.dropAnywhereHint")}</p>
      </div>
    </div>,
    document.body,
  );
}
