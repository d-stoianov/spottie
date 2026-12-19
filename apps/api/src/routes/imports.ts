import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { prisma } from "@spottie/db";
import { createImportSchema, importToNewAlbumSchema, presignZipSchema } from "@spottie/shared";
import { customAlphabet } from "nanoid";
import { DRIVE_SCOPE, PHOTOS_PICKER_SCOPE, hasGoogleScope } from "../lib/google";
import { dropboxDownloadUrl } from "../imports/dropbox";
import { createPickerSession, getPickerSession } from "../imports/gphotos";
import { albumTitle, icloudToken } from "../imports/icloud";
import { assertPhotoCapacity, limitsFor, ownedAlbum } from "../lib/albums";
import { QUEUES, enqueue } from "../lib/jobs";
import { AppError } from "../lib/errors";
import { importDto } from "../lib/serialize";
import { head, keys, presignPut } from "../lib/storage";
import { folderName, parseFolderId } from "../imports/gdrive";
import { requireUser, type AppEnv } from "./context";
import { parse } from "./validate";

const slugId = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);

/** Recent imports across all of the user's albums (dashboard), plus "Import" from the top bar into a new album. */
export const recentImports = new Hono<AppEnv>()
  // Google Photos picker before the album exists (top-bar Import).
  .post("/google-photos/session", async (c) => {
    const user = requireUser(c);
    if (!(await hasGoogleScope(user.id, PHOTOS_PICKER_SCOPE))) throw new HTTPException(400, { message: "Connect Google Photos first" });
    const s = await createPickerSession(user.id);
    return c.json({ sessionId: s.id, pickerUri: s.pickerUri });
  })
  .get("/google-photos/session/:sessionId", async (c) => {
    const s = await getPickerSession(requireUser(c).id, c.req.param("sessionId"));
    return c.json({ ready: Boolean(s.mediaItemsSet) });
  })
  /** Create an album and start importing into it: a Drive folder (named after it) or a Google Photos pick. */
  .post("/new-album", async (c) => {
    const user = requireUser(c);
    if (!limitsFor(user).imports) throw new AppError(402, "IMPORTS_NEED_ACCOUNT", "Imports are available once you create a free account.");
    const limit = limitsFor(user).albums;
    if ((await prisma.album.count({ where: { ownerId: user.id } })) >= limit) {
      throw new AppError(402, "PLAN_ALBUM_LIMIT", `Your plan allows ${limit} albums.`, { limit });
    }
    const input = parse(importToNewAlbumSchema, await c.req.json());

    let name: string;
    let params: object;
    if (input.source === "GOOGLE_DRIVE") {
      if (!(await hasGoogleScope(user.id, DRIVE_SCOPE))) throw new HTTPException(400, { message: "Connect Google Drive first" });
      const folderId = parseFolderId(input.folderUrl);
      if (!folderId) throw new HTTPException(400, { message: "Paste a Google Drive folder link" });
      try {
        name = await folderName(user.id, folderId);
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new HTTPException(400, { message: err instanceof Error ? err.message : "Can't open that folder" });
      }
      params = { folderId };
    } else {
      if (!(await hasGoogleScope(user.id, PHOTOS_PICKER_SCOPE))) throw new HTTPException(400, { message: "Connect Google Photos first" });
      const s = await getPickerSession(user.id, input.sessionId).catch(() => null);
      if (!s?.mediaItemsSet) throw new HTTPException(400, { message: "Pick photos in Google Photos first" });
      name = input.name || `Google Photos, ${new Date().toISOString().slice(0, 10)}`;
      params = { sessionId: input.sessionId };
    }

    const album = await prisma.album.create({ data: { name: name.slice(0, 120), ownerId: user.id, slug: slugId() } });
    const imp = await prisma.import.create({
      data: { albumId: album.id, userId: user.id, source: input.source, params, label: input.source === "GOOGLE_DRIVE" ? name : "Google Photos selection" },
    });
    await enqueue(QUEUES.importRun, [{ importId: imp.id }], 1);
    return c.json({ albumId: album.id, importId: imp.id }, 201);
  })
  .get("/", async (c) => {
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

  // Google Photos: open a Picker session; the browser shows pickerUri, then polls.
  .post("/:id/imports/google-photos/session", async (c) => {
    const user = requireUser(c);
    await ownedAlbum(user, c.req.param("id"));
    if (!(await hasGoogleScope(user.id, PHOTOS_PICKER_SCOPE))) throw new HTTPException(400, { message: "Connect Google Photos first" });
    const s = await createPickerSession(user.id);
    return c.json({ sessionId: s.id, pickerUri: s.pickerUri });
  })

  .get("/:id/imports/google-photos/session/:sessionId", async (c) => {
    const user = requireUser(c);
    await ownedAlbum(user, c.req.param("id"));
    const s = await getPickerSession(user.id, c.req.param("sessionId"));
    return c.json({ ready: Boolean(s.mediaItemsSet) });
  })

  .post("/:id/imports", async (c) => {
    const user = requireUser(c);
    const album = await ownedAlbum(user, c.req.param("id"));
    if (!limitsFor(user).imports) {
      throw new AppError(402, "IMPORTS_NEED_ACCOUNT", "Imports are available once you create a free account.");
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
    } else if (input.source === "GOOGLE_PHOTOS") {
      if (!(await hasGoogleScope(user.id, PHOTOS_PICKER_SCOPE))) throw new HTTPException(400, { message: "Connect Google Photos first" });
      const s = await getPickerSession(user.id, input.sessionId).catch(() => null);
      if (!s?.mediaItemsSet) throw new HTTPException(400, { message: "Pick photos in Google Photos first" });
      params = { sessionId: input.sessionId };
      label = "Google Photos selection";
    } else if (input.source === "DROPBOX") {
      const url = dropboxDownloadUrl(input.url);
      if (!url) throw new HTTPException(400, { message: "Paste a Dropbox shared folder or photo link (dropbox.com/scl/fo/…)" });
      params = { url };
      label = "Dropbox shared folder";
    } else if (input.source === "ICLOUD") {
      const token = icloudToken(input.url);
      if (!token) throw new HTTPException(400, { message: "Paste an iCloud shared album link (icloud.com/sharedalbum/#…)" });
      try {
        label = await albumTitle(token);
      } catch (err) {
        throw new HTTPException(400, { message: err instanceof Error ? err.message : "Can't open that shared album" });
      }
      params = { url: input.url };
    } else {
      if (!(await hasGoogleScope(user.id, DRIVE_SCOPE))) throw new HTTPException(400, { message: "Connect Google Drive first" });
      const folderId = parseFolderId(input.folderUrl);
      if (!folderId) throw new HTTPException(400, { message: "Paste a Google Drive folder link" });
      try {
        label = await folderName(user.id, folderId);
      } catch (err) {
        if (err instanceof AppError) throw err;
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
