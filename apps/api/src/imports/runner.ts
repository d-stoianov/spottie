import { prisma, type Import } from "@spottie/db";
import { photoBytesLimit } from "@spottie/shared";
import { countedPhotos, limitsFor, storageLimit, storageUsed } from "../lib/albums";
import { ingestPhoto } from "../lib/ingest";

/** The owner's storage ran out mid-import: the photo was not stored. */
export class StorageFullError extends Error {
  constructor() {
    super("Storage full");
  }
}
import { runZipImport } from "./zip";
import { runUrlImport } from "./urls";
import { runDriveImport } from "./gdrive";
import { runDropboxImport } from "./dropbox";
import { runGooglePhotosImport } from "./gphotos";
import { runIcloudImport } from "./icloud";

export interface ImportContext {
  imp: Import;
  /** Take one slot under the plan limit; false when the album is full. */
  reserve: () => boolean;
  /** Largest photo the album owner's plan accepts; bigger ones are skipped as failed. */
  maxPhotoBytes: number;
  /** Store a photo, within the owner's storage; throws StorageFullError when it doesn't fit. */
  ingest: (input: Omit<Parameters<typeof ingestPhoto>[0], "albumId" | "importId">) => Promise<string>;
  /** Give a reserved slot back (the photo failed to import). */
  release: () => void;
  progress: (delta: Partial<Record<"total" | "imported" | "skipped" | "failed", number>>) => Promise<void>;
}

export async function runImport(payload: { importId: string }) {
  const imp = await prisma.import.findUnique({ where: { id: payload.importId }, include: { album: { include: { owner: true } } } });
  if (!imp || imp.status === "DONE") return;

  await prisma.import.update({ where: { id: imp.id }, data: { status: "RUNNING", error: null } });
  const limits = limitsFor(imp.album.owner);
  const limit = limits.photosPerAlbum;
  let remaining = limit - (await countedPhotos(imp.albumId));
  let bytesLeft = storageLimit(imp.album.owner) - (await storageUsed(imp.album.ownerId));
  let storageFull = false;

  const ctx: ImportContext = {
    imp,
    reserve: () => (remaining > 0 ? (remaining--, true) : false),
    maxPhotoBytes: photoBytesLimit(limits),
    ingest: async (input) => {
      const size = input.size ?? (Buffer.isBuffer(input.body) ? input.body.length : 0);
      if (size > bytesLeft) {
        storageFull = true;
        throw new StorageFullError();
      }
      bytesLeft -= size;
      return ingestPhoto({ ...input, albumId: imp.albumId, importId: imp.id });
    },
    release: () => {
      remaining++;
    },
    progress: async (d) => {
      await prisma.import.update({
        where: { id: imp.id },
        data: {
          total: d.total !== undefined ? d.total : undefined,
          imported: d.imported ? { increment: d.imported } : undefined,
          skipped: d.skipped ? { increment: d.skipped } : undefined,
          failed: d.failed ? { increment: d.failed } : undefined,
        },
      });
    },
  };

  if (imp.source === "ZIP") await runZipImport(ctx);
  else if (imp.source === "URLS") await runUrlImport(ctx);
  else if (imp.source === "GOOGLE_DRIVE") await runDriveImport(ctx);
  else if (imp.source === "GOOGLE_PHOTOS") await runGooglePhotosImport(ctx);
  else if (imp.source === "DROPBOX") await runDropboxImport(ctx);
  else if (imp.source === "ICLOUD") await runIcloudImport(ctx);

  const after = await prisma.import.findUniqueOrThrow({ where: { id: imp.id } });
  await prisma.import.update({
    where: { id: imp.id },
    data: {
      status: "DONE",
      finishedAt: new Date(),
      // A code the webapp translates (and offers an upgrade with): the photos that fit were imported.
      error: storageFull ? "STORAGE_FULL" : after.skipped > 0 && remaining <= 0 ? `PHOTO_LIMIT_REACHED:${limit}` : after.error,
    },
  });
}

export async function markImportFailed(payload: { importId: string }, error: unknown) {
  await prisma.import.update({
    where: { id: payload.importId },
    data: { status: "FAILED", finishedAt: new Date(), error: error instanceof Error ? error.message : String(error) },
  });
}
