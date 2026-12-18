import { prisma } from "@spottie/db";
import { randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import { QUEUES, enqueue } from "./jobs";
import { extFor, keys, putObject } from "./storage";

/** Store one imported image and queue it for face processing. */
export async function ingestPhoto(input: {
  albumId: string;
  importId?: string;
  name: string;
  mimeType: string;
  body: Buffer | Readable;
  size?: number;
}) {
  const id = randomUUID();
  const storageKey = keys.photo(input.albumId, id, extFor(input.mimeType));
  await putObject(storageKey, input.body, input.mimeType);
  await prisma.photo.create({
    data: {
      id,
      albumId: input.albumId,
      importId: input.importId,
      storageKey,
      originalName: input.name.split("/").pop() || input.name,
      mimeType: input.mimeType,
      size: input.size ?? (Buffer.isBuffer(input.body) ? input.body.length : 0),
      status: "QUEUED",
    },
  });
  await enqueue(QUEUES.faceProcess, [{ photoId: id }]);
  return id;
}
