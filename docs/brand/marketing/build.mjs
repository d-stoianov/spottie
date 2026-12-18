/**
 * Marketing visuals for spottie (docs/BRAND.md). Writes HTML sources and renders PNGs with headless Chrome.
 *   node docs/brand/marketing/build.mjs
 * Photos come from apps/landing/public/landing (Unsplash License, see the README there).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const QRCode = createRequire(join(root, "apps/webapp/package.json"))("qrcode");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const photo = (f) => `file://${join(root, "apps/landing/public/landing", f)}`;
const B = { ink: "#0f1f3d", coral: "#ff6f61", coralText: "#e04a3c", blush: "#ffc7c0", soft: "#fff0ee", canvas: "#fbf8f6", night: "#0d1526", muted: "#5b6580" };

const mark = (size, dark = false) => { const t = dark ? "#313e58" : B.ink; const id = "m" + Math.random().toString(36).slice(2, 7);
  return `<svg width="${size}" height="${size}" viewBox="1 -2 41 41"><rect x="8" y="1" width="30" height="30" rx="9" fill="${B.blush}" transform="rotate(14 23 16)"/><rect x="6" y="2.5" width="31" height="31" rx="9" fill="${B.coral}" transform="rotate(7 21.5 18)"/><rect x="2" y="6" width="32" height="32" rx="9" fill="${t}"/><clipPath id="${id}"><rect x="2" y="6" width="32" height="32" rx="9"/></clipPath><g clip-path="url(#${id})"><circle cx="18" cy="38" r="13.4" fill="${B.coral}"/><circle cx="13.5" cy="31.9" r="2.4" fill="${t}"/><circle cx="22.5" cy="31.9" r="2.4" fill="${t}"/><circle cx="14.34" cy="31.06" r=".82" fill="#fff"/><circle cx="23.34" cy="31.06" r=".82" fill="#fff"/></g></svg>`; };
const lockup = (size, color, dark) => `<div style="display:flex;align-items:center;gap:${size * .22}px">${mark(size, dark)}<span style="font:800 ${size * .82}px/1 'Baloo 2';letter-spacing:-.02em;color:${color};margin-bottom:-${size * .06}px">spottie</span></div>`;
const found = (n, total) => `<div class="pill">${mark(26, true)}<div><b>Found you in ${n} photos</b><small>out of ${total} · 0.8s</small></div></div>`;
const head = (w, h, css) => `<!doctype html><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:'Plus Jakarta Sans',sans-serif;color:${B.ink}}
h1,h2{font-family:'Baloo 2';font-weight:800;letter-spacing:-.02em;margin:0}.c{color:${B.coral}}
.pill{display:inline-flex;align-items:center;gap:12px;background:rgba(255,255,255,.94);border-radius:18px;padding:12px 18px 12px 12px;box-shadow:0 12px 30px -12px rgba(13,21,38,.45)}
.pill b{display:block;font:700 18px 'Plus Jakarta Sans';color:${B.ink}}.pill small{font:500 13px 'Plus Jakarta Sans';color:${B.muted}}${css}</style>`;

/**
 * Brand lens (canvas, CSS px): an undistorted zoom over the face, a fish-eye bend and dark vignette only at the rim,
 * and the photo outside falling out of focus and into shadow. Pair it with a .ring div (coral ring + glass) at cx/cy.
 * posX/posY: object-position of the cover crop. M: zoom. Runs in the page; needs --allow-file-access-from-files.
 */
const lensScript = ({ W, H, posX, posY, cx, cy, R, radius = 0, M = 1.55, src = "hero-dance-floor.jpg" }) => `<script>
const img = new Image();
img.onload = () => {
  const cv = document.querySelector(".ph"), g = cv.getContext("2d"), S = 2, W = ${W} * S, H = ${H} * S;
  const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
  const ox = (W - w) * ${posX}, oy = (H - h) * ${posY}, cx = ${cx} * S, cy = ${cy} * S, R = ${R} * S, Q = 2;
  const layer = (blur) => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d");
    if (blur) x.filter = "blur(" + blur + "px)"; x.drawImage(img, ox - blur, oy - blur, w + 2 * blur, h + 2 * blur); return c; };
  // 1. Outside the lens: sharp near the glass, falling out of focus and into shadow further away.
  const sharp = layer(0), soft = layer(9 * S);
  const mask = sharp.getContext("2d"); mask.globalCompositeOperation = "destination-in";
  const fm = mask.createRadialGradient(cx, cy, R * 1.05, cx, cy, R * 2.6); fm.addColorStop(0, "#000"); fm.addColorStop(1, "rgba(0,0,0,0)");
  mask.fillStyle = fm; mask.fillRect(0, 0, W, H);
  g.save(); g.beginPath(); g.roundRect(0, 0, W, H, ${radius} * S); g.clip();
  g.drawImage(img, ox, oy, w, h); g.drawImage(soft, 0, 0); g.drawImage(sharp, 0, 0);
  const dark = g.createRadialGradient(cx, cy, R, cx, cy, Math.max(W, H) * 0.95);
  dark.addColorStop(0, "rgba(13,21,38,0)"); dark.addColorStop(0.35, "rgba(13,21,38,.38)"); dark.addColorStop(1, "rgba(13,21,38,.72)");
  g.fillStyle = dark; g.fillRect(0, 0, W, H); g.restore();
  // 2. Inside the lens, from a supersampled source: undistorted zoom over the inner 78% so faces never warp;
  //    only the rim bends (cubic Hermite from the zoomed radius back out to the photo's own radius).
  const hi = document.createElement("canvas"); hi.width = W * Q; hi.height = H * Q; const h2 = hi.getContext("2d");
  h2.imageSmoothingQuality = "high"; h2.drawImage(img, ox * Q, oy * Q, w * Q, h * Q);
  const src = h2.getImageData(0, 0, W * Q, H * Q).data, SW = W * Q, out = g.getImageData(cx - R, cy - R, 2 * R, 2 * R);
  const M = ${M}, A = 0.78;
  const srcT = (t) => { if (t <= A) return t / M; const u = (t - A) / (1 - A), p0 = A / M, p1 = 1, m0 = (1 - A) / M, m1 = 2.2 * (1 - A);
    return (2*u**3 - 3*u**2 + 1) * p0 + (u**3 - 2*u**2 + u) * m0 + (-2*u**3 + 3*u**2) * p1 + (u**3 - u**2) * m1; };
  const sample = (fx, fy, c) => { const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0, p = (xx, yy) => src[(yy * SW + xx) * 4 + c];
    return (p(x0, y0) * (1 - ax) + p(x0 + 1, y0) * ax) * (1 - ay) + (p(x0, y0 + 1) * (1 - ax) + p(x0 + 1, y0 + 1) * ax) * ay; };
  for (let y = 0; y < 2 * R; y++) for (let x = 0; x < 2 * R; x++) {
    const dx = x - R + .5, dy = y - R + .5, t = Math.hypot(dx, dy) / R; if (t >= 1) continue;
    const f = t ? srcT(t) / t : 1 / M, oi = (y * 2 * R + x) * 4;
    for (let c = 0; c < 3; c++) out.data[oi + c] = sample((cx + dx * f) * Q, (cy + dy * f) * Q, c);
    out.data[oi + 3] = 255;
  }
  g.putImageData(out, cx - R, cy - R);
  // 3. Lens vignette: the glass darkens toward its rim, like a real fish-eye.
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  const vg = g.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
  vg.addColorStop(0, "rgba(8,12,24,0)"); vg.addColorStop(0.6, "rgba(8,12,24,.25)"); vg.addColorStop(1, "rgba(8,12,24,.7)");
  g.fillStyle = vg; g.fillRect(cx - R, cy - R, 2 * R, 2 * R); g.restore();
};
img.src = "${photo(src)}";
</script>`;
/** The coral ring + glass that sits over lensScript's disc (R = inner radius, CSS px). */
const ringCss = (cx, cy, R) => `.ring{position:absolute;left:${cx - R - 7}px;top:${cy - R - 7}px;width:${2 * R + 14}px;height:${2 * R + 14}px;border-radius:50%;border:7px solid ${B.coral};box-shadow:0 0 0 6px rgba(255,255,255,.9),0 22px 50px -10px rgba(0,0,0,.55),inset 0 0 10px 2px rgba(13,21,38,.35)}.ring::after{content:'';position:absolute;inset:0;border-radius:50%;background:radial-gradient(ellipse 46% 30% at 34% 22%,rgba(255,255,255,.55),rgba(255,255,255,0) 70%),radial-gradient(circle at 50% 50%,rgba(255,255,255,0) 62%,rgba(255,255,255,.18) 86%,rgba(255,255,255,0) 100%)}`;

const assets = {
  // Link preview for social and chat apps (Open Graph / Twitter card).
  "og-image": [1200, 630, head(1200, 630, `
body{background:${B.night};display:flex}.l{width:610px;padding:64px 0 0 64px}.l h1{color:#fff;font-size:84px;line-height:.98;margin-top:70px}
.l p{color:#c9cfdc;font-size:24px;line-height:1.45;margin:26px 0 0;max-width:470px}.r{flex:1;position:relative;padding:40px 40px 40px 0}
.ph{display:block;width:550px;height:550px;border-radius:32px}.ring{position:absolute;left:156px;top:226px;width:198px;height:198px;border-radius:50%;border:7px solid ${B.coral};box-shadow:0 0 0 6px rgba(255,255,255,.9),0 22px 50px -10px rgba(0,0,0,.55),inset 0 0 10px 2px rgba(13,21,38,.35)}.ring::after{content:'';position:absolute;inset:0;border-radius:50%;background:radial-gradient(ellipse 46% 30% at 34% 22%,rgba(255,255,255,.55),rgba(255,255,255,0) 70%),radial-gradient(circle at 50% 50%,rgba(255,255,255,0) 62%,rgba(255,255,255,.18) 86%,rgba(255,255,255,0) 100%)}.r .pill{position:absolute;left:-40px;bottom:80px}`) + `<div class="l">${lockup(56, "#fff", true)}<h1>Stop scrolling.<br><span class="c">Start spotting.</span></h1><p>2,000 photos. One selfie. All of you.</p></div>
<div class="r"><canvas class="ph" width="1100" height="1100"></canvas><div class="ring"></div>${found(14, "1,847")}</div>
${lensScript({ W: 550, H: 550, posX: 0.58, posY: 0.4, cx: 255, cy: 285, R: 92, radius: 32 })}`],

  // Launch email hero (600 wide, the email's column). Same lens as the OG image; emails can't run canvas, so it ships as a JPG.
  "email-hero": [600, 300, head(600, 300, `body{background:${B.night}}.ph{display:block;width:600px;height:300px}
${ringCss(306, 150, 66)}.pill{position:absolute;left:306px;top:232px;white-space:nowrap;transform:translateX(-50%) scale(.86);transform-origin:center top}`) +
  `<canvas class="ph" width="1200" height="600"></canvas><div class="ring"></div>${found(14, "1,847")}
${lensScript({ W: 600, H: 300, posX: 0.5, posY: 0.58, cx: 306, cy: 150, R: 66, M: 1.5 })}`],

  // Square social post.
  "social-post": [1080, 1080, head(1080, 1080, `
body{background:radial-gradient(700px 500px at 100% 100%,#ffe3de,transparent 65%),linear-gradient(180deg,#fff6f3,#fdeeea);padding:72px}
h1{font-size:96px;line-height:.95}.g{position:absolute;left:72px;right:72px;top:400px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.t{aspect-ratio:5/4;border-radius:24px;background-size:cover;background-position:center;opacity:.55}.t.me{opacity:1;outline:8px solid ${B.coral};outline-offset:-8px;box-shadow:0 18px 40px -14px rgba(255,111,97,.7)}
.res{position:absolute;right:56px;bottom:56px;background:${B.night};color:#fff;border-radius:28px;padding:26px 30px;display:flex;align-items:center;gap:18px;box-shadow:0 24px 50px -20px rgba(13,21,38,.6)}
.res b{font:800 34px/1 'Baloo 2'}.res small{display:block;color:#9aa3b8;font-size:16px;margin-top:6px}.ft{position:absolute;left:72px;bottom:72px}`) +
  `<h1>2,000 photos.<br>One selfie.<br><span class="c">All of you.</span></h1>
<div class="g">${["dance-floor", "toast-bar", "selfie-group", "party-tent", "wedding-group", "friends-laughing"].map((f, i) => `<div class="t${i === 2 || i === 4 ? " me" : ""}" style="background-image:url('${photo(f + ".jpg")}')"></div>`).join("")}</div>
<div class="ft">${lockup(54, B.ink)}</div><div class="res">${mark(56, true)}<div><b>You're in 14 photos</b><small>Found by one selfie · 0.8s</small></div></div>`],

  // Printable table card for events (A6 portrait, 105 x 148 mm). Swap the QR for the album link.
  "table-card": [620, 874, head(620, 874, `
body{background:#fff;padding:44px 48px;display:flex;flex-direction:column;align-items:center;text-align:center;border:1px solid #eee}
.top{width:100%;height:180px;border-radius:24px;background:url('${photo("wedding-dance.jpg")}') center 35%/cover;position:relative;margin-bottom:-44px}
.badge{position:relative;background:#fff;border-radius:22px;padding:10px;box-shadow:0 10px 26px -12px rgba(15,31,61,.35)}
h1{font-size:46px;line-height:1;margin-top:18px}.ev{font-size:16px;color:${B.muted};margin-top:8px;font-weight:600}
.qr{margin-top:22px;padding:14px;border-radius:24px;border:3px solid ${B.coral};line-height:0}.steps{display:flex;gap:18px;margin-top:24px;font-size:14px;font-weight:600;color:${B.ink}}
.steps span{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9px;background:${B.soft};color:${B.coralText};font:800 15px 'Baloo 2';margin-right:7px}
.note{margin-top:auto;font-size:12.5px;color:${B.muted}}`) +
  `<div class="top"></div><div class="badge">${mark(64)}</div><h1>Find your photos<br><span class="c">from tonight</span></h1><div class="ev">Anna &amp; Tom · 14 June</div>
<div class="qr">__QR__</div><div class="steps"><div><span>1</span>Scan</div><div><span>2</span>Take a selfie</div><div><span>3</span>Get your photos</div></div>
<div class="note">No app, no account. Your selfie is never stored.<div style="display:flex;justify-content:center;margin-top:12px">${lockup(30, B.ink)}</div></div>`],
};

const qr = await QRCode.toString("https://spottie.co/a/anna-and-tom", { type: "svg", margin: 0, width: 230, color: { dark: B.ink, light: "#ffffff" } });
mkdirSync(join(here, "src"), { recursive: true });
for (const [name, [w, h, html]] of Object.entries(assets)) {
  const file = join(here, "src", `${name}.html`);
  writeFileSync(file, html.replace("__QR__", qr));
  execFileSync(CHROME, ["--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2", "--virtual-time-budget=8000", "--allow-file-access-from-files", `--window-size=${w},${h}`, `--screenshot=${join(here, name + ".png")}`, `file://${file}`], { stdio: "ignore" });
  console.log(`${name}.png  ${w * 2}x${h * 2}`);
}
