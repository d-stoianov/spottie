import QRCode from "qrcode";
import { BRAND } from "@/components/ui";

/**
 * Printable QR poster (A-series portrait, 1240x1754 = A4 at 150 dpi) or Instagram story: the album banner,
 * the peeking mark, the album name, a big QR code and the link. Drawn on a canvas so it
 * downloads as one PNG. The banner is loaded with CORS; if the bucket refuses, the poster
 * falls back to a navy banner instead of failing.
 */
/** A4 at 150 dpi for print, or a 9:16 Instagram story (same layout, scaled to the frame). */
const SIZES = { poster: [1240, 1754], story: [1080, 1920] } as const;
export type PosterFormat = keyof typeof SIZES;
const INK = BRAND.navy;
const CORAL_TEXT = "#e04a3c";
const MUTED = "#5b6580";

const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="1 -2 41 41"><rect x="8" y="1" width="30" height="30" rx="9" fill="${BRAND.blush}" transform="rotate(14 23 16)"/><rect x="6" y="2.5" width="31" height="31" rx="9" fill="${BRAND.coral}" transform="rotate(7 21.5 18)"/><rect x="2" y="6" width="32" height="32" rx="9" fill="${INK}"/><clipPath id="t"><rect x="2" y="6" width="32" height="32" rx="9"/></clipPath><g clip-path="url(#t)"><circle cx="18" cy="38" r="13.4" fill="${BRAND.coral}"/><circle cx="13.5" cy="31.9" r="2.4" fill="${INK}"/><circle cx="22.5" cy="31.9" r="2.4" fill="${INK}"/><circle cx="14.34" cy="31.06" r=".82" fill="#fff"/><circle cx="23.34" cy="31.06" r=".82" fill="#fff"/></g></svg>`;

function loadImage(src: string, cors = false) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    if (cors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Greedy word wrap; the last allowed line is ellipsized. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width <= maxWidth || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1]!;
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

export async function renderPoster(opts: { name: string; url: string; bannerUrl: string | null; tagline: string; steps: string; format?: PosterFormat }): Promise<Blob> {
  const [W, H] = SIZES[opts.format ?? "poster"];
  // A story has spare height: start lower so the layout sits in the middle, clear of Instagram's top bar.
  const top = opts.format === "story" ? 150 : 60;
  await Promise.all([
    document.fonts.load('800 84px "Baloo 2"'),
    document.fonts.load('700 40px "Plus Jakarta Sans"'),
    document.fonts.load('500 30px "Plus Jakarta Sans"'),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#fbf8f6";
  ctx.fillRect(0, 0, W, H);

  // Banner, inset with rounded corners.
  const bx = 60, by = top, bw = W - 120, bh = opts.format === "story" ? 560 : 620;
  ctx.save();
  roundRect(ctx, bx, by, bw, bh, 48);
  ctx.clip();
  ctx.fillStyle = INK;
  ctx.fillRect(bx, by, bw, bh);
  const banner = opts.bannerUrl ? await loadImage(opts.bannerUrl, true).catch(() => null) : null;
  if (banner) {
    const scale = Math.max(bw / banner.width, bh / banner.height);
    const w = banner.width * scale, h = banner.height * scale;
    ctx.drawImage(banner, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
    const g = ctx.createLinearGradient(0, by + bh * 0.55, 0, by + bh);
    g.addColorStop(0, "rgba(13,21,38,0)");
    g.addColorStop(1, "rgba(13,21,38,0.45)");
    ctx.fillStyle = g;
    ctx.fillRect(bx, by, bw, bh);
  }
  ctx.restore();

  // The mark peeks over the banner's bottom edge.
  const mark = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(MARK_SVG)}`);
  const ms = 190;
  ctx.drawImage(mark, (W - ms) / 2, by + bh - ms * 0.55, ms, ms);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // Album name.
  ctx.fillStyle = INK;
  ctx.font = '800 84px "Baloo 2"';
  let y = by + bh + 210;
  for (const line of wrap(ctx, opts.name, W - 200, 2)) {
    ctx.fillText(line, W / 2, y);
    y += 86;
  }

  // Tagline in coral.
  ctx.fillStyle = CORAL_TEXT;
  ctx.font = '700 40px "Plus Jakarta Sans"';
  y += 4;
  for (const line of wrap(ctx, opts.tagline, W - 220, 2)) {
    ctx.fillText(line, W / 2, y);
    y += 50;
  }

  // QR code on a white card with a blush frame.
  // The QR takes what's left between the tagline and the footer (smaller for two-line names).
  const qy = y + 44;
  const qs = Math.max(320, Math.min(460, H - 170 - qy - 130));
  roundRect(ctx, (W - qs) / 2 - 28, qy - 28, qs + 56, qs + 56, 40);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = BRAND.blush;
  ctx.stroke();
  const qrUrl = await QRCode.toDataURL(opts.url, { margin: 0, width: qs, errorCorrectionLevel: "M", color: { dark: INK, light: "#ffffff" } });
  ctx.drawImage(await loadImage(qrUrl), (W - qs) / 2, qy, qs, qs);

  // Steps and link.
  ctx.fillStyle = MUTED;
  ctx.font = '500 30px "Plus Jakarta Sans"';
  ctx.fillText(opts.steps, W / 2, qy + qs + 84);
  ctx.fillStyle = INK;
  ctx.font = '700 30px "Plus Jakarta Sans"';
  ctx.fillText(opts.url.replace(/^https?:\/\//, ""), W / 2, qy + qs + 128);

  // Footer wordmark.
  ctx.font = '800 40px "Baloo 2"';
  const word = "spottie";
  const ww = ctx.measureText(word).width;
  const fs = 48;
  const fx = (W - (fs + 12 + ww)) / 2;
  ctx.drawImage(mark, fx, H - 92, fs, fs);
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.fillText(word, fx + fs + 12, H - 56);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Poster failed"))), "image/png"));
}
