/**
 * Marketing visuals for spottie (docs/BRAND.md). Writes HTML sources and renders PNGs with headless Chrome.
 *   node docs/brand/marketing/build.mjs
 * Photos come from apps/web/public/landing (Unsplash License, see the README there).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../..");
const QRCode = createRequire(join(root, "apps/web/package.json"))("qrcode");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const photo = (f) => `file://${join(root, "apps/web/public/landing", f)}`;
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

const assets = {
  // Link preview for social and chat apps (Open Graph / Twitter card).
  "og-image": [1200, 630, head(1200, 630, `
body{background:${B.night};display:flex}.l{width:610px;padding:64px 0 0 64px}.l h1{color:#fff;font-size:84px;line-height:.98;margin-top:70px}
.l p{color:#c9cfdc;font-size:24px;line-height:1.45;margin:26px 0 0;max-width:470px}.r{flex:1;position:relative;padding:40px 40px 40px 0}
.ph{display:block;width:550px;height:550px;border-radius:32px}.ring{position:absolute;left:156px;top:226px;width:198px;height:198px;border-radius:50%;border:7px solid ${B.coral};box-shadow:0 0 0 6px rgba(255,255,255,.9),0 22px 50px -10px rgba(0,0,0,.55),inset 0 0 26px 6px rgba(13,21,38,.55)}.ring::after{content:'';position:absolute;inset:0;border-radius:50%;background:radial-gradient(ellipse 46% 30% at 34% 22%,rgba(255,255,255,.55),rgba(255,255,255,0) 70%),radial-gradient(circle at 50% 50%,rgba(255,255,255,0) 62%,rgba(255,255,255,.18) 86%,rgba(255,255,255,0) 100%)}.r .pill{position:absolute;left:-40px;bottom:80px}`) + `<div class="l">${lockup(56, "#fff", true)}<h1>Stop scrolling.<br><span class="c">Start spotting.</span></h1><p>2,000 photos. One selfie. All of you.</p></div>
<div class="r"><canvas class="ph" width="1100" height="1100"></canvas><div class="ring"></div>${found(14, "1,847")}</div>
<script>
// Fish-eye lens: draw the photo (object-fit cover, 58% 40%), then remap a disc so its centre bulges like glass.
const img = new Image();
img.onload = () => {
  const cv = document.querySelector(".ph"), g = cv.getContext("2d"), S = 2, W = 550 * S;
  const k = Math.max(W / img.width, W / img.height), w = img.width * k, h = img.height * k;
  g.save(); g.beginPath(); g.roundRect(0, 0, W, W, 32 * S); g.clip();
  g.drawImage(img, (W - w) * 0.58, (W - h) * 0.4, w, h); g.restore();
  const cx = 255 * S, cy = 285 * S, R = 92 * S;
  const src = g.getImageData(0, 0, W, W), out = g.getImageData(cx - R, cy - R, 2 * R, 2 * R);
  for (let y = 0; y < 2 * R; y++) for (let x = 0; x < 2 * R; x++) {
    const dx = x - R, dy = y - R, d = Math.hypot(dx, dy); if (d >= R) continue;
    const t = d / R, f = d ? (Math.pow(t, 1.75) * 0.82 * R) / d : 0; // barrel: magnify centre, squeeze the rim
    const sx = Math.round(cx + dx * f), sy = Math.round(cy + dy * f), si = (sy * W + sx) * 4, oi = (y * 2 * R + x) * 4;
    for (let c = 0; c < 4; c++) out.data[oi + c] = src.data[si + c];
  }
  g.putImageData(out, cx - R, cy - R);
  document.title = "ready";
};
img.src = "${photo("hero-dance-floor.jpg")}";
</script>`],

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

const qr = await QRCode.toString("https://spotme.app/a/anna-and-tom", { type: "svg", margin: 0, width: 230, color: { dark: B.ink, light: "#ffffff" } });
mkdirSync(join(here, "src"), { recursive: true });
for (const [name, [w, h, html]] of Object.entries(assets)) {
  const file = join(here, "src", `${name}.html`);
  writeFileSync(file, html.replace("__QR__", qr));
  execFileSync(CHROME, ["--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=2", "--virtual-time-budget=8000", "--allow-file-access-from-files", `--window-size=${w},${h}`, `--screenshot=${join(here, name + ".png")}`, `file://${file}`], { stdio: "ignore" });
  console.log(`${name}.png  ${w * 2}x${h * 2}`);
}
