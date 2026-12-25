import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { prisma } from "@spottie/db";
import { createImportSchema, importToNewAlbumSchema, presignZipSchema, zipImportBytesLimit } from "@spottie/shared";
import { customAlphabet } from "nanoid";
import { DRIVE_SCOPE, PHOTOS_PICKER_SCOPE, hasGoogleScope } from "../lib/google";
import { dropboxDownloadUrl, isDropboxDirectLink } from "../imports/dropbox";
import { createPickerSession, getPickerSession } from "../imports/gphotos";
import { albumTitle, icloudToken } from "../imports/icloud";
import { assertPhotoCapacity, limitsFor, ownedAlbum } from "../lib/albums";
import { track } from "../lib/analytics";
import { notifyOwner } from "../lib/notify";
import { QUEUES, enqueue } from "../lib/jobs";
import { AppError } from "../lib/errors";
import { importDto } from "../lib/serialize";
import { deleteKeys, head, keys, presignPut } from "../lib/storage";
import { assertFolderReadable, folderName } from "../imports/gdrive";
import { env } from "../env";
import { googleToken } from "../lib/google";
import { requireUser, type AppEnv } from "./context";
import { parse } from "./validate";

/** Each plan imports zips up to its own size (PLAN_LIMITS[tier].zipImportGb). */
function assertZipSize(user: Parameters<typeof limitsFor>[0], size: number) {
  const limits = limitsFor(user);
  if (size > zipImportBytesLimit(limits))
    throw new AppError(413, "ZIP_TOO_LARGE", `Zip archives can be up to ${limits.zipImportGb} GB on your plan.`, { gb: limits.zipImportGb });
}

const slugId = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);

/** A Dropbox Chooser selection (or a pasted shared link) → import params and a label. */
function dropboxSelection(input: { url?: string; files?: { url: string; name: string }[] }) {
  if (input.files?.length) {
    // Chooser links: shared file links (…/scl/fi/…, downloaded with dl=1) or direct links.
    const files = input.files.map((f) => ({ name: f.name, url: isDropboxDirectLink(f.url) ? f.url : dropboxDownloadUrl(f.url) }));
    if (files.some((f) => !f.url)) throw new HTTPException(400, { message: "Those aren't Dropbox photo links" });
    return { params: { files }, label: `${files.length} photos from Dropbox` };
  }
  const url = input.url ? dropboxDownloadUrl(input.url) : null;
  if (!url) throw new HTTPException(400, { message: "Paste a Dropbox shared folder or photo link (dropbox.com/scl/fo/…)" });
  return { params: { url }, label: "Dropbox shared folder" };
}

/**
 * A Google Picker selection → import params and a name: a folder (its name; its photos must be
 * readable under drive.file) or picked photo files (drive.file grants exactly those).
 */
async function driveSelection(userId: string, input: { folderId?: string; fileIds?: string[] }) {
  if (!(await hasGoogleScope(userId, DRIVE_SCOPE))) throw new HTTPException(400, { message: "Connect Google Drive first" });
  if (input.fileIds?.length) return { params: { fileIds: input.fileIds }, name: null as string | null, label: `${input.fileIds.length} photos from Google Drive` };
  if (!input.folderId) throw new HTTPException(400, { message: "Choose a folder or photos in Google Drive" });
  try {
    const name = await folderName(userId, input.folderId);
    await assertFolderReadable(userId, input.folderId);
    return { params: { folderId: input.folderId }, name, label: name };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new HTTPException(400, { message: err instanceof Error ? err.message : "Can't open that folder" });
  }
}

/** Recent imports across all of the user's albums (dashboard), plus "Import" from the top bar into a new album. */
export const recentImports = new Hono<AppEnv>()
  /** What the browser needs to open Google's Drive Picker: the user's token, our API key and app id. */
  .get("/google-drive/picker", async (c) => {
    const user = requireUser(c);
    if (!(await hasGoogleScope(user.id, DRIVE_SCOPE))) throw new HTTPException(400, { message: "Connect Google Drive first" });
    if (!env.GOOGLE_PICKER_API_KEY || !env.GOOGLE_CLIENT_ID) {
      throw new AppError(503, "GOOGLE_PICKER_NOT_CONFIGURED", "Google Drive imports aren't set up on this server yet.");
    }
    return c.json({
      accessToken: await googleToken(user.id),
      apiKey: env.GOOGLE_PICKER_API_KEY,
      // The Cloud project number, the numeric prefix of the OAuth client id.
      appId: env.GOOGLE_CLIENT_ID.split("-")[0],
    });
  })
  /** The Dropbox Chooser's app key (public; the Chooser script needs it). */
  .get("/dropbox/config", (c) => {
    requireUser(c);
    if (!env.DROPBOX_APP_KEY) throw new AppError(503, "DROPBOX_NOT_CONFIGURED", "Dropbox imports aren't set up on this server yet.");
    return c.json({ appKey: env.DROPBOX_APP_KEY });
  })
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
    let label: string;
    if (input.source === "GOOGLE_DRIVE") {
      const sel = await driveSelection(user.id, input);
      name = input.name || sel.name || `Google Drive, ${new Date().toISOString().slice(0, 10)}`;
      params = sel.params;
      label = sel.label;
    } else if (input.source === "DROPBOX") {
      const sel = dropboxSelection(input);
      name = input.name || `Dropbox, ${new Date().toISOString().slice(0, 10)}`;
      params = sel.params;
      label = sel.label;
    } else {
      if (!(await hasGoogleScope(user.id, PHOTOS_PICKER_SCOPE))) throw new HTTPException(400, { message: "Connect Google Photos first" });
      const s = await getPickerSession(user.id, input.sessionId).catch(() => null);
      if (!s?.mediaItemsSet) throw new HTTPException(400, { message: "Pick photos in Google Photos first" });
      name = input.name || `Google Photos, ${new Date().toISOString().slice(0, 10)}`;
      params = { sessionId: input.sessionId };
      label = "Google Photos selection";
    }

    const album = await prisma.album.create({ data: { name: name.slice(0, 120), ownerId: user.id, slug: slugId() } });
    const imp = await prisma.import.create({
      data: { albumId: album.id, userId: user.id, source: input.source, params, label },
    });
    await enqueue(QUEUES.importRun, [{ importId: imp.id }], 1);
    track(user.id, "album_created", { source: input.source });
    notifyOwner(`📸 Album created (import: ${input.source})`, user.id);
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
    const { name, size } = parse(presignZipSchema, await c.req.json());
    assertZipSize(user, size);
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
      const uploaded = await head(input.key);
      if (!uploaded) throw new HTTPException(400, { message: "Upload the zip first" });
      // A presigned PUT can't cap its size, so check what actually arrived.
      try {
        assertZipSize(user, uploaded.size);
      } catch (e) {
        await deleteKeys([input.key]);
        throw e;
      }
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
      const sel = dropboxSelection(input);
      params = sel.params;
      label = sel.label;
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
      const sel = await driveSelection(user.id, input);
      params = sel.params;
      label = sel.label;
    }

    const imp = await prisma.import.create({
      data: { albumId: album.id, userId: user.id, source: input.source, params, label },
    });
    // Imports are resumable only from scratch, so a single attempt.
    await enqueue(QUEUES.importRun, [{ importId: imp.id }], 1);
    return c.json(importDto(imp), 201);
  });
