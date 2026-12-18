// Upload the demo sample photos to the bucket, and optionally re-seed albums with them.
//   pnpm --filter @spottie/api samples:upload                 upload apps/api/seed/first-event/*.jpg
//   pnpm --filter @spottie/api samples:upload --reseed <id>…  also replace those albums' photos with the samples
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { prisma } from "@spottie/db";
import { env } from "../env";
import { SAMPLE_PREFIX, seedSampleAlbum } from "../lib/samples";
import { deleteKeys, deletePrefix, putObject } from "../lib/storage";

const dir = fileURLToPath(new URL("../../seed/first-event/", import.meta.url));
const files = (await readdir(dir)).filter((f) => f.endsWith(".jpg")).sort();
await deletePrefix(SAMPLE_PREFIX);
for (const f of files) await putObject(`${SAMPLE_PREFIX}${f}`, await readFile(dir + f), "image/jpeg");
console.log(`Bucket ${env.S3_BUCKET}: ${files.length} sample photos in ${SAMPLE_PREFIX}`);

const i = process.argv.indexOf("--reseed");
for (const albumId of i >= 0 ? process.argv.slice(i + 1) : []) {
  const album = await prisma.album.findUniqueOrThrow({ where: { id: albumId } });
  // Faces and match results go with the photos (cascade); the old cover image too.
  await prisma.photo.deleteMany({ where: { albumId } });
  await prisma.matchSession.deleteMany({ where: { albumId } });
  await deletePrefix(`albums/${albumId}/photos/`);
  if (album.coverKey) await deleteKeys([album.coverKey]);
  await prisma.album.update({ where: { id: albumId }, data: { coverKey: null, coverPhotoId: null, matchCount: 0 } });
  await seedSampleAlbum(albumId);
  console.log(`Re-seeded "${album.name}" (${albumId}) with ${files.length} sample photos; the face worker is scanning them.`);
}
await prisma.$disconnect();
