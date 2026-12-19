import { prisma } from "@spottie/db";
import { DEMO_LIFETIME_DAYS } from "@spottie/shared";
import { deletePrefix, keys } from "./storage";

/**
 * Demos are temporary: an anonymous account is deleted DEMO_LIFETIME_DAYS after it was made, with its
 * albums, photos and uploads (signing up turns it into a real account first, so nothing is lost then).
 * The demo's storage and face data cost us money for people who may never come back.
 */
export async function sweepAbandonedDemos() {
  const stale = await prisma.user.findMany({
    where: { isAnonymous: true, createdAt: { lt: new Date(Date.now() - DEMO_LIFETIME_DAYS * 24 * 3600_000) } },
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

