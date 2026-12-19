import { prisma, type Import } from "@spottie/db";
import { photoBytesLimit } from "@spottie/shared";
import { countedPhotos, limitsFor } from "../lib/albums";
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

  const ctx: ImportContext = {
    imp,
    reserve: () => (remaining > 0 ? (remaining--, true) : false),
    maxPhotoBytes: photoBytesLimit(limits),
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
      error: after.skipped > 0 && remaining <= 0 ? `PHOTO_LIMIT_REACHED:${limit}` : after.error,
    },
  });
}

export async function markImportFailed(payload: { importId: string }, error: unknown) {
  await prisma.import.update({
    where: { id: payload.importId },
    data: { status: "FAILED", finishedAt: new Date(), error: error instanceof Error ? error.message : String(error) },
  });
}
