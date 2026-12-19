// Queue face detection again for photos already scanned, so they pick up worker changes
// (multi-size detection, weaker faces kept, mirrored embeddings).
//   pnpm --filter @spottie/api faces:rescan <albumId>…   these albums
//   pnpm --filter @spottie/api faces:rescan --all        every album
// Each photo is briefly PROCESSING while the worker redoes it. Existing match sessions keep their results.
import { prisma } from "@spottie/db";
import { QUEUES, enqueue } from "../lib/jobs";

const args = process.argv.slice(2);
if (!args.length) {
  console.error("Usage: faces:rescan <albumId>… | --all");
  process.exit(1);
}
const photos = await prisma.photo.findMany({
  where: { status: { in: ["READY", "NO_FACES"] }, ...(args.includes("--all") ? {} : { albumId: { in: args } }) },
  select: { id: true },
});
await enqueue(QUEUES.faceProcess, photos.map((p) => ({ photoId: p.id })));
console.log(`Queued ${photos.length} photos for a new face scan`);
await prisma.$disconnect();
