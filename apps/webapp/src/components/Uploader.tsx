import { useTranslation } from "react-i18next";
import { UploadCloud } from "lucide-react";
import { useImperativeHandle, useRef, useState, type DragEvent, type Ref } from "react";
import { formatBytes, usePhotoUpload } from "@/lib/upload";
import { Button, Card, CardHeader, ErrorNote } from "./ui";
import { PHOTO_FILE_ACCEPT } from "@spottie/shared";

export interface UploaderHandle {
  pick: (folder: boolean) => void;
}

export async function filesFromDrop(e: DragEvent): Promise<File[]> {
  // Walk dropped folders too (webkitGetAsEntry), not just loose files.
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

export function Uploader({ albumId, remaining, ref }: { albumId: string; remaining: number; ref?: Ref<UploaderHandle> }) {
  const { t } = useTranslation();
  const { state, upload } = usePhotoUpload(albumId);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const pct = state.bytesTotal ? Math.round((state.bytesDone / state.bytesTotal) * 100) : 0;

  useImperativeHandle(ref, () => ({ pick: (f) => (f ? folder : input).current?.click() }), []);

  return (
    <Card className="p-6">
      <CardHeader title={t("upload.title")} action={<span className="text-[13px] text-muted">{t("upload.leftOnPlan", { count: remaining })}</span>} />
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
          <div className="space-y-3">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">
                {t("upload.uploading", { done: state.done, total: state.total })}
              </span>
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
          <div className="flex flex-col items-center gap-3 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-white text-coral shadow-sm">
              <UploadCloud className="size-6" strokeWidth={1.75} />
            </span>
            <div>
              <p className="font-medium">{t("upload.dropHere")}</p>
              <p className="text-[13px] text-muted">{t("upload.formats")}</p>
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
      {!state.active && state.total > 0 && (
        <p className="mt-3 text-[13px] text-muted">
          {t("upload.uploaded", { count: state.done })}
          {state.failed ? ` ${t("upload.skipped", { count: state.failed })}` : ""}
        </p>
      )}
      {state.error && (
        <div className="mt-3">
          <ErrorNote error={state.error} />
        </div>
      )}
    </Card>
  );
}
