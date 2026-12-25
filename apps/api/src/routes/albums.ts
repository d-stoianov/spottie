import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { customAlphabet } from "nanoid";
import { prisma } from "@spottie/db";
import {
  COVER_IMAGE_TYPES,
  MAX_COVER_BYTES,
  completePhotosSchema,
  createAlbumRequestSchema,
  photoBytesLimit,
  presignPhotosSchema,
  updateAlbumSchema,
  type PhotoSort,
  type PresignedUpload,
} from "@spottie/shared";
import { assertPhotoCapacity, assertStorage, coversFor, limitsFor, ownedAlbum, statsFor } from "../lib/albums";
import { track } from "../lib/analytics";
import { notifyOwner } from "../lib/notify";
import { QUEUES, enqueue } from "../lib/jobs";
import { seedSampleAlbum } from "../lib/samples";
import { AppError } from "../lib/errors";
import { albumDto, photoDto } from "../lib/serialize";
import { deleteKeys, deletePrefix, extFor, head, keys, presignPut, putObject } from "../lib/storage";
import { requireUser, type AppEnv } from "./context";
import { parse } from "./validate";
import { variantKey } from "../lib/variants";

const slugId = customAlphabet("abcdefghijkmnpqrstuvwxyz23456789", 10);

export const albums = new Hono<AppEnv>()
  .get("/", async (c) => {
    const user = requireUser(c);
    const list = await prisma.album.findMany({ where: { ownerId: user.id }, orderBy: { createdAt: "desc" } });
    const [stats, covers] = await Promise.all([statsFor(list.map((a) => a.id)), coversFor(list)]);
    return c.json(await Promise.all(list.map((a) => albumDto(a, stats.get(a.id)!, covers.get(a.id) ?? null))));
  })

  .post("/", async (c) => {
    const user = requireUser(c);
    const { sample, ...input } = parse(createAlbumRequestSchema, await c.req.json());
    const limit = limitsFor(user).albums;
    if ((await prisma.album.count({ where: { ownerId: user.id } })) >= limit) {
      throw user.isAnonymous
        ? new AppError(402, "DEMO_ALBUM_LIMIT", "The demo includes one album. Create a free account for more.")
        : new AppError(402, "PLAN_ALBUM_LIMIT", `Your plan allows ${limit} albums.`, { limit });
    }
    let album = await prisma.album.create({ data: { ...input, ownerId: user.id, slug: slugId() } });
    if (sample) album = (await seedSampleAlbum(album.id)) ?? album;
    // The demo's own sample album is already covered by "Demo started".
    if (!user.isAnonymous) {
      track(user.id, "album_created", { source: sample ? "sample" : "manual" });
      notifyOwner(`📸 Album created${sample ? " (sample)" : ""}`, user.id);
    } else if (!sample) notifyOwner("📸 Album created in a demo");
    const [stats, covers] = await Promise.all([statsFor([album.id]), coversFor([album])]);
    return c.json(await albumDto(album, stats.get(album.id)!, covers.get(album.id) ?? null), 201);
  })

  .get("/:id", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const [stats, covers] = await Promise.all([statsFor([album.id]), coversFor([album])]);
    return c.json(await albumDto(album, stats.get(album.id)!, covers.get(album.id) ?? null));
  })

  .patch("/:id", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const input = parse(updateAlbumSchema, await c.req.json());
    if (input.coverPhotoId) {
      const cover = await prisma.photo.findFirst({ where: { id: input.coverPhotoId, albumId: album.id } });
      if (!cover || cover.status !== "READY") throw new HTTPException(400, { message: "Only processed photos can be the cover" });
    }
    // Picking a photo replaces an uploaded cover.
    const data = input.coverPhotoId ? { ...input, coverKey: null } : input;
    const updated = await prisma.album.update({ where: { id: album.id }, data });
    if (input.coverPhotoId && album.coverKey) await deleteKeys([album.coverKey]);
    const [stats, covers] = await Promise.all([statsFor([album.id]), coversFor([updated])]);
    return c.json(await albumDto(updated, stats.get(album.id)!, covers.get(album.id) ?? null));
  })

  // Upload a cover/banner image (multipart field "image"). Replaces any earlier cover.
  .post("/:id/cover", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const image = (await c.req.formData()).get("image");
    if (!(image instanceof Blob) || image.size === 0) throw new AppError(400, "COVER_MISSING", "Choose an image");
    if (!COVER_IMAGE_TYPES.includes(image.type as never)) throw new AppError(415, "COVER_TYPE", "Use a JPEG, PNG or WebP image");
    if (image.size > MAX_COVER_BYTES) throw new AppError(413, "COVER_TOO_LARGE", "The image is too large");
    const key = keys.cover(album.id, crypto.randomUUID().slice(0, 8), extFor(image.type));
    await putObject(key, Buffer.from(await image.arrayBuffer()), image.type);
    const updated = await prisma.album.update({ where: { id: album.id }, data: { coverKey: key, coverPhotoId: null } });
    if (album.coverKey) await deleteKeys([album.coverKey]);
    const [stats, covers] = await Promise.all([statsFor([album.id]), coversFor([updated])]);
    return c.json(await albumDto(updated, stats.get(album.id)!, covers.get(album.id) ?? null));
  })

  // Back to the automatic cover (the album's first photo).
  .delete("/:id/cover", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const updated = await prisma.album.update({ where: { id: album.id }, data: { coverKey: null, coverPhotoId: null } });
    if (album.coverKey) await deleteKeys([album.coverKey]);
    const [stats, covers] = await Promise.all([statsFor([album.id]), coversFor([updated])]);
    return c.json(await albumDto(updated, stats.get(album.id)!, covers.get(album.id) ?? null));
  })

  .delete("/:id", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    await deletePrefix(keys.albumPrefix(album.id));
    await prisma.album.delete({ where: { id: album.id } });
    return c.body(null, 204);
  })

  // ── Photos ────────────────────────────────────────────────────────────────

  .get("/:id/photos", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const offset = Math.max(0, Number(c.req.query("offset") ?? 0));
    const limit = Math.min(200, Math.max(1, Number(c.req.query("limit") ?? 60)));
    const status = c.req.query("status");
    const sort = c.req.query("sort") as PhotoSort | undefined;
    // Capture time first (photos without EXIF dates last), then upload order as a stable tie-break.
    const orderBy =
      sort === "taken" || sort === "taken-desc"
        ? [{ takenAt: { sort: sort === "taken" ? ("asc" as const) : ("desc" as const), nulls: "last" as const } }, { createdAt: "asc" as const }, { id: "asc" as const }]
        : [{ createdAt: "desc" as const }, { id: "desc" as const }];
    const where = {
      albumId: album.id,
      status: status === "issues" ? { in: ["NO_FACES", "FAILED", "DUPLICATE", "NSFW"] as const } : { not: "PENDING_UPLOAD" as const },
    };
    const [total, photos] = await Promise.all([
      prisma.photo.count({ where: where as never }),
      prisma.photo.findMany({ where: where as never, orderBy, skip: offset, take: limit }),
    ]);
    return c.json({ total, photos: await Promise.all(photos.map(photoDto)) });
  })

  // Step 1 of a browser upload: reserve rows and hand out presigned PUT URLs.
  .post("/:id/photos/presign", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const { files } = parse(presignPhotosSchema, await c.req.json());
    await assertPhotoCapacity(album.id, album.ownerId, files.length);
    await assertStorage(album.ownerId, files.reduce((s, f) => s + f.size, 0));
    const limits = limitsFor(requireUser(c));
    if (files.some((f) => f.size > photoBytesLimit(limits)))
      throw new AppError(413, "PHOTO_TOO_LARGE", `Photos can be up to ${limits.maxPhotoMb} MB on your plan`, { mb: limits.maxPhotoMb });
    const uploads: PresignedUpload[] = [];
    for (const f of files) {
      const id = crypto.randomUUID();
      const storageKey = keys.photo(album.id, id, extFor(f.type));
      await prisma.photo.create({
        data: { id, albumId: album.id, storageKey, originalName: f.name, mimeType: f.type, size: f.size },
      });
      uploads.push({ photoId: id, url: await presignPut(storageKey, f.type), headers: { "Content-Type": f.type } });
    }
    return c.json({ uploads });
  })

  // Step 2: confirm what actually landed in the bucket and queue it.
  .post("/:id/photos/complete", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const { photoIds } = parse(completePhotosSchema, await c.req.json());
    const pending = await prisma.photo.findMany({
      where: { id: { in: photoIds }, albumId: album.id, status: "PENDING_UPLOAD" },
    });
    const queued: string[] = [];
    const maxBytes = photoBytesLimit(limitsFor(requireUser(c)));
    for (const p of pending) {
      const obj = await head(p.storageKey);
      if (!obj) continue;
      // The size was declared at presign; check what actually arrived.
      if (obj.size > maxBytes) {
        await deleteKeys([p.storageKey]);
        await prisma.photo.delete({ where: { id: p.id } });
        continue;
      }
      await prisma.photo.update({ where: { id: p.id }, data: { status: "QUEUED", size: obj.size } });
      queued.push(p.id);
    }
    await enqueue(QUEUES.faceProcess, queued.map((photoId) => ({ photoId })));
    return c.json({ queued: queued.length });
  })

  .post("/:id/photos/retry", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const failed = await prisma.photo.findMany({ where: { albumId: album.id, status: "FAILED" }, select: { id: true } });
    await prisma.photo.updateMany({ where: { id: { in: failed.map((p) => p.id) } }, data: { status: "QUEUED", error: null } });
    await enqueue(QUEUES.faceProcess, failed.map((p) => ({ photoId: p.id })));
    return c.json({ queued: failed.length });
  })

  /** Delete many photos at once (Library selection): files, thumbnails, rows and their faces. */
  .post("/:id/photos/delete", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const body = (await c.req.json().catch(() => ({}))) as { photoIds?: unknown };
    const ids = Array.isArray(body.photoIds) ? body.photoIds.filter((x): x is string => typeof x === "string").slice(0, 5000) : [];
    if (!ids.length) throw new HTTPException(400, { message: "No photos selected" });
    const photos = await prisma.photo.findMany({ where: { albumId: album.id, id: { in: ids } }, select: { id: true, storageKey: true, thumbKey: true } });
    await deleteKeys(
      photos.flatMap((p) => [p.storageKey, p.thumbKey, variantKey({ albumId: album.id, id: p.id }, "s"), variantKey({ albumId: album.id, id: p.id }, "l")]).filter((k): k is string => Boolean(k)),
    );
    await prisma.photo.deleteMany({ where: { albumId: album.id, id: { in: photos.map((p) => p.id) } } });
    if (album.coverPhotoId && photos.some((p) => p.id === album.coverPhotoId)) {
      await prisma.album.update({ where: { id: album.id }, data: { coverPhotoId: null } });
    }
    return c.json({ deleted: photos.length });
  })

  .delete("/:id/photos/:photoId", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const photo = await prisma.photo.findFirst({ where: { id: c.req.param("photoId"), albumId: album.id } });
    if (!photo) throw new HTTPException(404, { message: "Photo not found" });
    await deleteKeys([photo.storageKey, photo.thumbKey, variantKey(photo, "s"), variantKey(photo, "l")].filter((k): k is string => Boolean(k)));
    await prisma.photo.delete({ where: { id: photo.id } });
    if (album.coverPhotoId === photo.id) await prisma.album.update({ where: { id: album.id }, data: { coverPhotoId: null } });
    return c.body(null, 204);
  });
