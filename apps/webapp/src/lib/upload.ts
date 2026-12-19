import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { ACCEPTED_IMAGE_TYPES, PLAN_LIMITS, photoBytesLimit, type PresignedUpload } from "@spottie/shared";
import i18n from "@/i18n";
import { api, putWithProgress } from "./api";
import { useMe } from "./queries";

const BATCH = 50;
const PARALLEL = 4;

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
}

const idle: UploadState = { active: false, total: 0, done: 0, failed: 0, bytesTotal: 0, bytesDone: 0, tooLarge: 0, error: null };

function mimeOf(f: File): string | null {
  if ((ACCEPTED_IMAGE_TYPES as readonly string[]).includes(f.type)) return f.type;
  const ext = f.name.toLowerCase().split(".").pop();
  return ext === "heic" ? "image/heic" : ext === "heif" ? "image/heif" : null;
}

/** Direct-to-bucket uploads: presign in batches, PUT in parallel, then confirm. */
export function usePhotoUpload(albumId: string) {
  const qc = useQueryClient();
  const [state, setState] = useState<UploadState>(idle);
  const busy = useRef(false);
  const { data: me } = useMe();
  const maxBytes = photoBytesLimit(me?.limits ?? PLAN_LIMITS.FREE);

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
      const bytesTotal = files.reduce((s, f) => s + f.size, 0);
      setState({ ...idle, active: true, total: files.length, failed: unsupported, tooLarge, bytesTotal });
      const progress = new Map<File, number>();
      const tick = () =>
        setState((s) => ({ ...s, bytesDone: [...progress.values()].reduce((a, b) => a + b, 0) }));

      try {
        for (let i = 0; i < files.length; i += BATCH) {
          const batch = files.slice(i, i + BATCH);
          const { uploads } = await api<{ uploads: PresignedUpload[] }>(`/albums/${albumId}/photos/presign`, {
            method: "POST",
            json: { files: batch.map((f) => ({ name: f.name, type: mimeOf(f)!, size: f.size })) },
          });
          const ok: string[] = [];
          let next = 0;
          const workers = Array.from({ length: PARALLEL }, async () => {
            while (next < batch.length) {
              const idx = next++;
              const file = batch[idx]!;
              const u = uploads[idx]!;
              try {
                await putWithProgress(u.url, file, u.headers, (loaded) => {
                  progress.set(file, loaded);
                  tick();
                });
                ok.push(u.photoId);
                setState((s) => ({ ...s, done: s.done + 1 }));
              } catch {
                setState((s) => ({ ...s, failed: s.failed + 1 }));
              }
            }
          });
          await Promise.all(workers);
          if (ok.length) await api(`/albums/${albumId}/photos/complete`, { method: "POST", json: { photoIds: ok } });
          qc.invalidateQueries({ queryKey: ["album", albumId] });
          qc.invalidateQueries({ queryKey: ["photos", albumId] });
        }
        setState((s) => ({ ...s, active: false }));
      } catch (e) {
        setState((s) => ({ ...s, active: false, error: e instanceof Error ? e : i18n.t("upload.failed") }));
      } finally {
        busy.current = false;
        qc.invalidateQueries({ queryKey: ["album", albumId] });
        qc.invalidateQueries({ queryKey: ["photos", albumId] });
        qc.invalidateQueries({ queryKey: ["me"] }); // storage used
      }
    },
    [albumId, qc, maxBytes],
  );

  return { state, upload, reset: () => setState(idle) };
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
