import pLimit from "p-limit";
import { prisma } from "@spotme/db";
import { auth } from "../auth";
import { ingestPhoto } from "../lib/ingest";
import { MAX_PHOTO_BYTES } from "@spotme/shared";
import type { ImportContext } from "./runner";

const API = "https://www.googleapis.com/drive/v3";
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
}

/** Accepts a folder URL (…/folders/<id>), an ?id= link, or a bare folder id. */
export function parseFolderId(input: string): string | null {
  const s = input.trim();
  const m = s.match(/\/folders\/([\w-]{10,})/) ?? s.match(/[?&]id=([\w-]{10,})/);
  if (m) return m[1]!;
  return /^[\w-]{10,}$/.test(s) ? s : null;
}

async function token(userId: string) {
  // Better Auth refreshes the Google access token when it has expired.
  const account = await prisma.account.findFirst({ where: { userId, providerId: "google" }, select: { id: true } });
  if (!account) throw new Error("Google Drive is not connected");
  const res = await auth.api.getAccessToken({ body: { accountId: account.id, userId } });
  if (!res?.accessToken) throw new Error("Google Drive is not connected");
  return res.accessToken;
}

async function drive<T>(userId: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${await token(userId)}` } });
  if (!res.ok) throw new Error(`Google Drive: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

export async function folderName(userId: string, folderId: string) {
  const f = await drive<DriveFile>(userId, `/files/${folderId}?fields=id,name,mimeType&supportsAllDrives=true`);
  if (f.mimeType !== "application/vnd.google-apps.folder") throw new Error("That link is not a Drive folder");
  return f.name;
}

async function listImages(userId: string, folderId: string, depth = 0): Promise<DriveFile[]> {
  const out: DriveFile[] = [];
  let pageToken = "";
  do {
    const q = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
    const page = await drive<{ files: DriveFile[]; nextPageToken?: string }>(
      userId,
      `/files?q=${q}&fields=nextPageToken,files(id,name,mimeType,size)&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true${pageToken ? `&pageToken=${pageToken}` : ""}`,
    );
    for (const f of page.files) {
      if (f.mimeType === "application/vnd.google-apps.folder" && depth < 5) out.push(...(await listImages(userId, f.id, depth + 1)));
      else if (IMAGE_TYPES.has(f.mimeType)) out.push(f);
    }
    pageToken = page.nextPageToken ?? "";
  } while (pageToken);
  return out;
}

export async function runDriveImport(ctx: ImportContext) {
  const { folderId } = ctx.imp.params as { folderId: string };
  const userId = ctx.imp.userId;
  const files = await listImages(userId, folderId);
  await ctx.progress({ total: files.length });

  const limit = pLimit(4);
  await Promise.all(
    files.map((f) =>
      limit(async () => {
        if (Number(f.size ?? 0) > MAX_PHOTO_BYTES) return ctx.progress({ failed: 1 });
        if (!ctx.reserve()) return ctx.progress({ skipped: 1 });
        try {
          const res = await fetch(`${API}/files/${f.id}?alt=media&supportsAllDrives=true`, {
            headers: { Authorization: `Bearer ${await token(userId)}` },
            signal: AbortSignal.timeout(120_000),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const body = Buffer.from(await res.arrayBuffer());
          await ingestPhoto({ albumId: ctx.imp.albumId, importId: ctx.imp.id, name: f.name, mimeType: f.mimeType, body });
          await ctx.progress({ imported: 1 });
        } catch (err) {
          ctx.release();
          console.warn("[import:gdrive]", f.name, err instanceof Error ? err.message : err);
          await ctx.progress({ failed: 1 });
        }
      }),
    ),
  );
}
