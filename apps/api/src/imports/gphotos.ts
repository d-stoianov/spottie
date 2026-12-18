import pLimit from "p-limit";
import { MAX_PHOTO_BYTES } from "@spottie/shared";
import { googleToken } from "../lib/google";
import { ingestPhoto } from "../lib/ingest";
import type { ImportContext } from "./runner";

/**
 * Google Photos via the official Picker API: the user picks photos in Google's own
 * picker window; we then read exactly those items. (Google retired library-wide
 * read access for third-party apps in 2025, so this is the supported route.)
 */
const API = "https://photospicker.googleapis.com/v1";
const OK_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

async function call<T>(userId: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await googleToken(userId)}`, "Content-Type": "application/json", ...init.headers },
  });
  if (!res.ok) throw new Error(`Google Photos: ${res.status} ${await res.text()}`);
  return (res.status === 204 ? {} : await res.json()) as T;
}

export interface PickerSession {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  pollingConfig?: { pollInterval?: string; timeoutIn?: string };
}

export function createPickerSession(userId: string) {
  return call<PickerSession>(userId, "/sessions", { method: "POST", body: JSON.stringify({ pickingConfig: { maxItemCount: "2000" } }) });
}

export function getPickerSession(userId: string, sessionId: string) {
  return call<PickerSession>(userId, `/sessions/${encodeURIComponent(sessionId)}`);
}

interface PickedItem {
  id: string;
  type?: string;
  mediaFile: { baseUrl: string; mimeType: string; filename: string };
}

export async function runGooglePhotosImport(ctx: ImportContext) {
  const { sessionId } = ctx.imp.params as { sessionId: string };
  const userId = ctx.imp.userId;

  const items: PickedItem[] = [];
  let pageToken = "";
  do {
    const page = await call<{ mediaItems?: PickedItem[]; nextPageToken?: string }>(
      userId,
      `/mediaItems?sessionId=${encodeURIComponent(sessionId)}&pageSize=100${pageToken ? `&pageToken=${pageToken}` : ""}`,
    );
    items.push(...(page.mediaItems ?? []).filter((m) => m.type !== "VIDEO" && OK_TYPES.has(m.mediaFile.mimeType)));
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  await ctx.progress({ total: items.length });

  const limit = pLimit(4);
  await Promise.all(
    items.map((m) =>
      limit(async () => {
        if (!ctx.reserve()) return ctx.progress({ skipped: 1 });
        try {
          // "=d" asks for the original bytes (with metadata).
          const res = await fetch(`${m.mediaFile.baseUrl}=d`, {
            headers: { Authorization: `Bearer ${await googleToken(userId)}` },
            signal: AbortSignal.timeout(120_000),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const body = Buffer.from(await res.arrayBuffer());
          if (body.length > MAX_PHOTO_BYTES) throw new Error("Too large");
          await ingestPhoto({ albumId: ctx.imp.albumId, importId: ctx.imp.id, name: m.mediaFile.filename, mimeType: m.mediaFile.mimeType, body });
          await ctx.progress({ imported: 1 });
        } catch (err) {
          ctx.release();
          console.warn("[import:gphotos]", m.mediaFile.filename, err instanceof Error ? err.message : err);
          await ctx.progress({ failed: 1 });
        }
      }),
    ),
  );
  // Sessions expire on their own; deleting frees the picked set right away.
  await call(userId, `/sessions/${encodeURIComponent(sessionId)}`, { method: "DELETE" }).catch(() => {});
}
