import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { prisma } from "@spotme/db";
import { createImportSchema, presignZipSchema } from "@spotme/shared";
import { DRIVE_SCOPE } from "../auth";
import { assertPhotoCapacity, limitsFor, ownedAlbum } from "../lib/albums";
import { QUEUES, enqueue } from "../lib/jobs";
import { importDto } from "../lib/serialize";
import { head, keys, presignPut } from "../lib/storage";
import { folderName, parseFolderId } from "../imports/gdrive";
import { requireUser, type AppEnv } from "./context";
import { parse } from "./validate";

/** Recent imports across all of the user's albums (dashboard). */
export const recentImports = new Hono<AppEnv>().get("/", async (c) => {
  const user = requireUser(c);
  const list = await prisma.import.findMany({
    where: { album: { ownerId: user.id } },
    include: { album: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: 6,
  });
  return c.json(list.map((i) => ({ ...importDto(i), albumId: i.album.id, albumName: i.album.name })));
});

export const imports = new Hono<AppEnv>()
  .get("/:id/imports", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const list = await prisma.import.findMany({ where: { albumId: album.id }, orderBy: { createdAt: "desc" }, take: 20 });
    return c.json(list.map(importDto));
  })

  .post("/:id/imports/zip-upload", async (c) => {
    const user = requireUser(c);
    await ownedAlbum(user, c.req.param("id"));
    const { name } = parse(presignZipSchema, await c.req.json());
    const key = keys.importUpload(user.id, crypto.randomUUID());
    return c.json({ key, name, url: await presignPut(key, "application/zip"), headers: { "Content-Type": "application/zip" } });
  })

  .post("/:id/imports", async (c) => {
    const user = requireUser(c);
    const album = await ownedAlbum(user, c.req.param("id"));
    if (!limitsFor(user).imports) {
      throw new HTTPException(402, { message: "Imports are available once you create a free account." });
    }
    await assertPhotoCapacity(album.id, album.ownerId, 1);
    const input = parse(createImportSchema, await c.req.json());

    let params: object;
    let label: string;
    if (input.source === "ZIP") {
      if (!input.key.startsWith(`imports/${user.id}/`)) throw new HTTPException(400, { message: "Invalid upload" });
      if (!(await head(input.key))) throw new HTTPException(400, { message: "Upload the zip first" });
      params = { key: input.key };
      label = input.name ?? "Zip archive";
    } else if (input.source === "URLS") {
      params = { urls: [...new Set(input.urls)] };
      label = `${input.urls.length} links`;
    } else {
      const google = await prisma.account.findFirst({ where: { userId: user.id, providerId: "google" } });
      if (!google?.scope?.includes(DRIVE_SCOPE)) throw new HTTPException(400, { message: "Connect Google Drive first" });
      const folderId = parseFolderId(input.folderUrl);
      if (!folderId) throw new HTTPException(400, { message: "Paste a Google Drive folder link" });
      try {
        label = await folderName(user.id, folderId);
      } catch (err) {
        throw new HTTPException(400, { message: err instanceof Error ? err.message : "Can't open that folder" });
      }
      params = { folderId };
    }

    const imp = await prisma.import.create({
      data: { albumId: album.id, userId: user.id, source: input.source, params, label },
    });
    // Imports are resumable only from scratch, so a single attempt.
    await enqueue(QUEUES.importRun, [{ importId: imp.id }], 1);
    return c.json(importDto(imp), 201);
  });
