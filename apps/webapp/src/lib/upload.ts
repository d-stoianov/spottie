import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { ACCEPTED_IMAGE_TYPES, PLAN_LIMITS, photoBytesLimit, type PresignedUpload } from "@spottie/shared";
import i18n from "@/i18n";
import { api, putWithProgress } from "./api";
import { useMe } from "./queries";

const BATCH = 50;
const PARALLEL = 4;

export type UploadItemStatus = "queued" | "uploading" | "done" | "failed";
export interface UploadItem {
  file: File;
  status: UploadItemStatus;
  loaded: number;
}

export interface UploadState {
  active: boolean;
  total: number;
  done: number;
  failed: number;
  bytesTotal: number;
  bytesDone: number;
  /** Photos left out for being over the plan's size limit (shown with an upgrade link). */
  tooLarge: number;
  /** An API error (its code is translated by ErrorNote) or a message. */
  error: unknown;
  /** Every file of this upload, in order, with its own progress (for the thumbnail strip). */
  items: UploadItem[];
  /** The upload was stopped with cancel(); photos already sent are kept. */
  cancelled: boolean;
}

const idle: UploadState = { active: false, total: 0, done: 0, failed: 0, bytesTotal: 0, bytesDone: 0, tooLarge: 0, error: null, items: [], cancelled: false };

function mimeOf(f: File): string | null {
  if ((ACCEPTED_IMAGE_TYPES as readonly string[]).includes(f.type)) return f.type;
  const ext = f.name.toLowerCase().split(".").pop();
  return ext === "heic" ? "image/heic" : ext === "heif" ? "image/heif" : null;
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/**
 * Direct-to-bucket uploads: presign in batches, PUT in parallel, then confirm. Can be cancelled (photos
 * already sent stay) and the failed ones retried. Leaving the page mid-upload asks first.
 */
export function usePhotoUpload(albumId: string) {
  const qc = useQueryClient();
  const [state, setState] = useState<UploadState>(idle);
  const busy = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const { data: me } = useMe();
  const maxBytes = photoBytesLimit(me?.limits ?? PLAN_LIMITS.FREE);

  // Closing the tab would cut the upload off: let the browser ask.
  useEffect(() => {
    if (!state.active) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.active]);

  // Stop an upload that is still running when its panel goes away.
  useEffect(() => () => abort.current?.abort(), []);

  const upload = useCallback(
    async (input: File[]) => {
      if (busy.current) return;
      const photos = input.filter((f) => mimeOf(f));
      const files = photos.filter((f) => f.size <= maxBytes);
      const tooLarge = photos.length - files.length;
      const unsupported = input.length - photos.length;
      if (!files.length) {
        setState({ ...idle, tooLarge, error: unsupported && !tooLarge ? i18n.t("upload.unsupported") : null });
        return;
      }
      busy.current = true;
      const controller = new AbortController();
      abort.current = controller;
      const bytesTotal = files.reduce((s, f) => s + f.size, 0);
      const items: UploadItem[] = files.map((file) => ({ file, status: "queued", loaded: 0 }));
      setState({ ...idle, active: true, total: files.length, failed: unsupported, tooLarge, bytesTotal, items });
      let bytesDone = 0;
      // Progress events come many times a second per file: apply them at most once per frame.
      let frame = 0;
      const flush = () => {
        frame = 0;
        setState((s) => ({ ...s, bytesDone, items: [...items] }));
      };
      const schedule = () => (frame ||= requestAnimationFrame(flush));
      const setItem = (i: number, patch: Partial<UploadItem>) => {
        const item = items[i]!;
        bytesDone += (patch.loaded ?? item.loaded) - item.loaded;
        items[i] = { ...item, ...patch };
        schedule();
      };

      try {
        for (let start = 0; start < files.length && !controller.signal.aborted; start += BATCH) {
          const batch = files.slice(start, start + BATCH);
          const { uploads } = await api<{ uploads: PresignedUpload[] }>(`/albums/${albumId}/photos/presign`, {
            method: "POST",
            json: { files: batch.map((f) => ({ name: f.name, type: mimeOf(f)!, size: f.size })) },
            signal: controller.signal,
          });
          const ok: string[] = [];
          let next = 0;
          const workers = Array.from({ length: PARALLEL }, async () => {
            while (next < batch.length && !controller.signal.aborted) {
              const idx = next++;
              const at = start + idx;
              const file = batch[idx]!;
              const u = uploads[idx]!;
              setItem(at, { status: "uploading" });
              try {
                await putWithProgress(u.url, file, u.headers, (loaded) => setItem(at, { loaded }), controller.signal);
                ok.push(u.photoId);
                setItem(at, { status: "done", loaded: file.size });
                setState((s) => ({ ...s, done: s.done + 1 }));
              } catch (e) {
                if (isAbort(e)) {
                  setItem(at, { status: "queued", loaded: 0 });
                  return;
                }
                setItem(at, { status: "failed", loaded: 0 });
                setState((s) => ({ ...s, failed: s.failed + 1 }));
              }
            }
          });
          await Promise.all(workers);
          // Confirm what made it, even after a cancel, so those photos aren't left half-uploaded.
          if (ok.length) await api(`/albums/${albumId}/photos/complete`, { method: "POST", json: { photoIds: ok } });
          qc.invalidateQueries({ queryKey: ["album", albumId] });
          qc.invalidateQueries({ queryKey: ["photos", albumId] });
        }
        setState((s) => ({ ...s, active: false, cancelled: controller.signal.aborted }));
      } catch (e) {
        if (isAbort(e)) setState((s) => ({ ...s, active: false, cancelled: true }));
        else setState((s) => ({ ...s, active: false, error: e instanceof Error ? e : i18n.t("upload.failed") }));
      } finally {
        if (frame) cancelAnimationFrame(frame);
        flush();
        busy.current = false;
        abort.current = null;
        qc.invalidateQueries({ queryKey: ["album", albumId] });
        qc.invalidateQueries({ queryKey: ["albums"] });
        qc.invalidateQueries({ queryKey: ["photos", albumId] });
        qc.invalidateQueries({ queryKey: ["me"] }); // storage used
      }
    },
    [albumId, qc, maxBytes],
  );

  const cancel = useCallback(() => abort.current?.abort(), []);
  /** Upload again the photos that failed (and, after a cancel, those not sent yet). */
  const retry = useCallback(() => {
    const again = state.items.filter((i) => i.status === "failed" || i.status === "queued").map((i) => i.file);
    if (again.length) void upload(again);
  }, [state.items, upload]);

  return { state, upload, cancel, retry, reset: () => setState(idle) };
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

/** Upload speed (bytes/s) over the last few seconds, and the time left at that pace. */
export function useTransferRate(bytesDone: number, bytesTotal: number, active: boolean) {
  const samples = useRef<{ t: number; b: number }[]>([]);
  const [rate, setRate] = useState(0);
  useEffect(() => {
    if (!active) {
      samples.current = [];
      setRate(0);
      return;
    }
    const now = performance.now();
    const list = samples.current;
    list.push({ t: now, b: bytesDone });
    while (list.length > 2 && now - list[0]!.t > 5000) list.shift();
    const first = list[0]!;
    if (now - first.t > 800) setRate(((bytesDone - first.b) / (now - first.t)) * 1000);
  }, [bytesDone, active]);
  const secondsLeft = rate > 0 ? Math.max(0, (bytesTotal - bytesDone) / rate) : null;
  return { rate, secondsLeft };
}
