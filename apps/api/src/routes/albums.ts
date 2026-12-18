import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { customAlphabet } from "nanoid";
import { prisma } from "@spotme/db";
import {
  completePhotosSchema,
  createAlbumSchema,
  presignPhotosSchema,
  updateAlbumSchema,
  type PresignedUpload,
} from "@spotme/shared";
import { assertPhotoCapacity, coversFor, limitsFor, ownedAlbum, statsFor } from "../lib/albums";
import { QUEUES, enqueue } from "../lib/jobs";
import { albumDto, photoDto } from "../lib/serialize";
import { deleteKeys, deletePrefix, extFor, head, keys, presignPut } from "../lib/storage";
import { requireUser, type AppEnv } from "./context";
import { parse } from "./validate";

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
    const input = parse(createAlbumSchema, await c.req.json());
    const limit = limitsFor(user).albums;
    if ((await prisma.album.count({ where: { ownerId: user.id } })) >= limit) {
      throw new HTTPException(402, {
        message: user.isAnonymous
          ? "The demo includes one album. Create a free account for more."
          : `Your plan allows ${limit} albums.`,
      });
    }
    const album = await prisma.album.create({ data: { ...input, ownerId: user.id, slug: slugId() } });
    const stats = await statsFor([album.id]);
    return c.json(await albumDto(album, stats.get(album.id)!, null), 201);
  })

  .get("/:id", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const [stats, covers] = await Promise.all([statsFor([album.id]), coversFor([album])]);
    return c.json(await albumDto(album, stats.get(album.id)!, covers.get(album.id) ?? null));
  })

  .patch("/:id", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const input = parse(updateAlbumSchema, await c.req.json());
    const updated = await prisma.album.update({ where: { id: album.id }, data: input });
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
    const where = {
      albumId: album.id,
      status: status === "issues" ? { in: ["NO_FACES", "FAILED", "DUPLICATE"] as const } : { not: "PENDING_UPLOAD" as const },
    };
    const [total, photos] = await Promise.all([
      prisma.photo.count({ where: where as never }),
      prisma.photo.findMany({ where: where as never, orderBy: { createdAt: "desc" }, skip: offset, take: limit }),
    ]);
    return c.json({ total, photos: await Promise.all(photos.map(photoDto)) });
  })

  // Step 1 of a browser upload: reserve rows and hand out presigned PUT URLs.
  .post("/:id/photos/presign", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const { files } = parse(presignPhotosSchema, await c.req.json());
    await assertPhotoCapacity(album.id, album.ownerId, files.length);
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
    for (const p of pending) {
      const obj = await head(p.storageKey);
      if (!obj) continue;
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

  .delete("/:id/photos/:photoId", async (c) => {
    const album = await ownedAlbum(requireUser(c), c.req.param("id"));
    const photo = await prisma.photo.findFirst({ where: { id: c.req.param("photoId"), albumId: album.id } });
    if (!photo) throw new HTTPException(404, { message: "Photo not found" });
    await deleteKeys([photo.storageKey, photo.thumbKey].filter((k): k is string => Boolean(k)));
    await prisma.photo.delete({ where: { id: photo.id } });
    if (album.coverPhotoId === photo.id) await prisma.album.update({ where: { id: album.id }, data: { coverPhotoId: null } });
    return c.body(null, 204);
  });
