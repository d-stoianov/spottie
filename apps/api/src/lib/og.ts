import sharp, { type OverlayOptions } from "sharp";
import type { Album } from "@spottie/db";
import { env } from "../env";
import { coversFor } from "./albums";
import { getStream } from "./storage";

/**
 * Link previews for guest album links (app.spottie.co/a/<slug>): WhatsApp, iMessage, Telegram, Slack…
 * don't run the app's JavaScript, so the webapp's Caddy sends their crawlers to /api/public/og/a/<slug>
 * (docker/Caddyfile.webapp). That returns Open Graph tags; the image is the album cover with the brand.
 */
export const OG_W = 1200;
export const OG_H = 630;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const apiUrl = () => (env.BETTER_AUTH_URL ?? "").replace(/\/$/, "");
const landingOg = () => `${(env.LANDING_URL ?? "https://spottie.co").replace(/\/$/, "")}/og-image.jpg`;

export function ogHtml(o: { url: string; title: string; description: string; image: string; imageAlt: string }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}" />
<meta name="robots" content="noindex" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="spottie" />
<meta property="og:url" content="${esc(o.url)}" />
<meta property="og:title" content="${esc(o.title)}" />
<meta property="og:description" content="${esc(o.description)}" />
<meta property="og:image" content="${esc(o.image)}" />
<meta property="og:image:width" content="${OG_W}" />
<meta property="og:image:height" content="${OG_H}" />
<meta property="og:image:alt" content="${esc(o.imageAlt)}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(o.title)}" />
<meta name="twitter:description" content="${esc(o.description)}" />
<meta name="twitter:image" content="${esc(o.image)}" />
<meta http-equiv="refresh" content="0; url=${esc(o.url)}" />
</head><body><a href="${esc(o.url)}">${esc(o.title)}</a></body></html>`;
}

/** Preview for an album link; a generic spottie card when the album is missing or its link is off. */
export async function albumPreview(slug: string, album: Album | null, photoCount: number) {
  const url = `${env.APP_URL.replace(/\/$/, "")}/a/${encodeURIComponent(slug)}`;
  if (!album || !album.isPublic) {
    return ogHtml({
      url,
      title: "spottie: find yourself in every event photo",
      description: "Take one selfie and get every event photo you're in.",
      image: landingOg(),
      imageAlt: "spottie",
    });
  }
  const cover = (await coversFor([album])).get(album.id);
  const version = encodeURIComponent((cover?.fullKey ?? "none").slice(-16));
  return ogHtml({
    url,
    title: `${album.name} · spottie`,
    description: `Take one selfie and get every photo you're in.${photoCount ? ` ${photoCount.toLocaleString("en")} photos.` : ""}`,
    image: cover ? `${apiUrl()}/api/public/albums/${encodeURIComponent(slug)}/og.jpg?v=${version}` : landingOg(),
    imageAlt: album.name,
  });
}

// The white spottie lockup, fetched once from the app's static files.
let lockup: Promise<Buffer | null> | null = null;
function lockupPng() {
  lockup ??= fetch(`${env.APP_URL.replace(/\/$/, "")}/brand/spottie-lockup-dark.png`, { signal: AbortSignal.timeout(10_000) })
    .then(async (r) => (r.ok && r.headers.get("content-type")?.includes("image/png") ? Buffer.from(await r.arrayBuffer()) : null))
    .catch(() => null)
    .then((b) => {
      if (!b) lockup = null; // retry next time
      return b;
    });
  return lockup;
}

const rendered = new Map<string, Buffer>(); // fullKey → JPEG (covers rarely change; keep the last few)

/** 1200×630 JPEG: the cover, cropped around its subject, with a navy fade and the spottie lockup. */
export async function albumOgImage(album: Album): Promise<Buffer | null> {
  const cover = (await coversFor([album])).get(album.id);
  if (!cover) return null;
  const hit = rendered.get(cover.fullKey);
  if (hit) return hit;

  const chunks: Buffer[] = [];
  for await (const c of await getStream(cover.fullKey)) chunks.push(c as Buffer);
  const fade = Buffer.from(
    `<svg width="${OG_W}" height="${OG_H}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">` +
      `<stop offset="0.55" stop-color="#0d1526" stop-opacity="0"/><stop offset="1" stop-color="#0d1526" stop-opacity="0.78"/>` +
      `</linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/></svg>`,
  );
  const layers: OverlayOptions[] = [{ input: fade }];
  const logo = await lockupPng();
  if (logo) layers.push({ input: await sharp(logo).resize({ height: 72 }).toBuffer(), left: 48, top: OG_H - 72 - 40 });

  const jpg = await sharp(Buffer.concat(chunks))
    .rotate()
    .resize(OG_W, OG_H, { fit: "cover", position: sharp.strategy.attention })
    .composite(layers)
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  rendered.set(cover.fullKey, jpg);
  if (rendered.size > 50) rendered.delete(rendered.keys().next().value!);
  return jpg;
}
