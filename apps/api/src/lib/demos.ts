import { prisma } from "@spottie/db";
import { deletePrefix, keys } from "./storage";

/**
 * Abandoned demos: anonymous users whose sessions have all expired (30 days after their last
 * visit) can never get back in, so delete them with their albums, photos and uploads.
 */
export async function sweepAbandonedDemos() {
  const stale = await prisma.user.findMany({
    where: {
      isAnonymous: true,
      createdAt: { lt: new Date(Date.now() - 24 * 3600_000) },
      sessions: { none: { expiresAt: { gt: new Date() } } },
    },
    select: { id: true, albums: { select: { id: true } } },
    take: 100,
  });
  for (const user of stale) {
    try {
      for (const a of user.albums) await deletePrefix(keys.albumPrefix(a.id));
      await deletePrefix(`imports/${user.id}/`);
      await deletePrefix(`avatars/${user.id}/`);
      await prisma.user.delete({ where: { id: user.id } }); // albums, photos, faces, sessions cascade
    } catch (e) {
      console.error("[sweep] demo cleanup failed for", user.id, e);
    }
  }
  if (stale.length) console.info(`[sweep] removed ${stale.length} abandoned demo account(s)`);
}

