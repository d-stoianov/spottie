import pLimit from "p-limit";
import { ingestPhoto } from "../lib/ingest";
import type { ImportContext } from "./runner";

/**
 * iCloud Shared Albums (public website links: https://www.icloud.com/sharedalbum/#<token>).
 * Apple has no official API; this uses the same JSON endpoints the iCloud web viewer calls.
 * Shared Albums store photos at up to ~2048px on the long edge, which is plenty for matching.
 */

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export function icloudToken(input: string): string | null {
  try {
    const url = new URL(input.trim());
    if (!/(^|\.)icloud\.com$/.test(url.hostname) || !url.pathname.startsWith("/sharedalbum")) return null;
    const token = url.hash.replace(/^#/, "").split(";")[0]!;
    return /^[A-Za-z0-9]{10,}$/.test(token) ? token : null;
  } catch {
    return null;
  }
}

function partitionHost(token: string) {
  const n = token[0] === "A" ? BASE62.indexOf(token[1]!) : BASE62.indexOf(token[1]!) * 62 + BASE62.indexOf(token[2]!);
  return `p${String(n).padStart(2, "0")}-sharedstreams.icloud.com`;
}

async function post<T>(host: string, token: string, path: string, body: object): Promise<{ host: string; data: T }> {
  const res = await fetch(`https://${host}/${token}/sharedstreams/${path}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const data = (await res.json().catch(() => ({}))) as T & { "X-Apple-MMe-Host"?: string };
  // 330: the album lives on another partition; Apple tells us which.
  if (res.status === 330 && data["X-Apple-MMe-Host"]) return post(data["X-Apple-MMe-Host"], token, path, body);
  if (!res.ok) throw new Error(`iCloud returned ${res.status}. Is "Public Website" turned on for the shared album?`);
  return { host, data };
}

interface StreamPhoto {
  photoGuid: string;
  mediaAssetType?: string;
  caption?: string;
  derivatives: Record<string, { checksum: string; fileSize: string; width: string; height: string }>;
}

export async function albumTitle(token: string) {
  const { data } = await post<{ streamName?: string }>(partitionHost(token), token, "webstream", { streamCtag: null });
  return data.streamName ?? "iCloud shared album";
}

export async function runIcloudImport(ctx: ImportContext) {
  const { url } = ctx.imp.params as { url: string };
  const token = icloudToken(url);
  if (!token) throw new Error("Not an iCloud shared album link");

  const { host, data } = await post<{ photos?: StreamPhoto[] }>(partitionHost(token), token, "webstream", { streamCtag: null });
  const photos = (data.photos ?? []).filter((p) => p.mediaAssetType !== "video");
  await ctx.progress({ total: photos.length });

  // Largest derivative of each photo.
  const best = photos.map((p) => {
    const d = Object.values(p.derivatives).sort((a, b) => Number(b.width) * Number(b.height) - Number(a.width) * Number(a.height))[0]!;
    return { guid: p.photoGuid, checksum: d.checksum };
  });

  const limit = pLimit(4);
  for (let i = 0; i < best.length; i += 25) {
    const batch = best.slice(i, i + 25);
    const { data: urls } = await post<{ items: Record<string, { url_location: string; url_path: string }> }>(host, token, "webasseturls", {
      photoGuids: batch.map((b) => b.guid),
    });
    await Promise.all(
      batch.map((b, k) =>
        limit(async () => {
          const item = urls.items[b.checksum];
          if (!item) return ctx.progress({ failed: 1 });
          if (!ctx.reserve()) return ctx.progress({ skipped: 1 });
          try {
            const res = await fetch(`https://${item.url_location}${item.url_path}`, { signal: AbortSignal.timeout(120_000) });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const type = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0]!;
            const mimeType = type.startsWith("image/") ? type : "image/jpeg";
            const body = Buffer.from(await res.arrayBuffer());
            if (body.length > ctx.maxPhotoBytes) throw new Error("Too large");
            await ingestPhoto({ albumId: ctx.imp.albumId, importId: ctx.imp.id, name: `icloud-${i + k + 1}.jpg`, mimeType, body });
            await ctx.progress({ imported: 1 });
          } catch (err) {
            ctx.release();
            console.warn("[import:icloud]", err instanceof Error ? err.message : err);
            await ctx.progress({ failed: 1 });
          }
        }),
      ),
    );
  }
}
