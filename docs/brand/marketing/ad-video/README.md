# Ad video: "Every event photo, one home"

An 18-second promo for Instagram (Reels and feed), TikTok and Reddit, made as a Claude **Motion** video
(scenes written as HTML/CSS/JS). The artifact itself was deleted; this folder holds everything needed to
make it again or change it.

**Story** (cut to the music at 120 bpm):

| Seconds | Scene | On screen |
| --- | --- | --- |
| 0–4 | `folder` | A shared folder of 1,847 party photos scrolls on and on: "1,847 party photos." then "Nobody finds theirs." |
| 4–10 | `home` | The photos fly into a spottie album, which settles into a library of events: "Keep every event in spottie." "Up to 100 GB of photo storage" |
| 10–12 | `share` | Album card with a QR code and link: "Share one link." |
| 12–15 | `selfie` | A phone scans a guest's face, then "Found you in 14 photos": "One selfie finds yours." |
| 15–18 | `end` | Logo, "Every event photo, one home.", button "Try it free at spottie.co" |

**Exported:** `spottie-ad.mp4`, vertical 1080×1920, 18 s, with sound (Reels, TikTok, Stories).

The album names, photo counts, the `app.spottie.co/a/rooftop` link and the QR code are made up for the ad
(the QR doesn't scan).

**Formats:** vertical 9:16 (the film's own size), square 1:1 and portrait 4:5 (`shared-2-ratios.js`, plus
layout branches on `kit.H` in each scene).

**Variants:** `light/` (warm canvas, coral, navy) and `night/` (navy ground, white type, the dark logo).
They are the same code; only `base.css` (colors, `--lk-light`/`--lk-dark` logo switch) and `scenes.json`'s
`background` differ.

**Music** (each folder): `score.js` piano and house beat; `score-2.js` warm rhodes and soft "ooh",
half-time; `score-3.js` bright house with plucks and supersaw; `score-4.js` no music (the sound effects
in `score.js` still play).

**Files:** `scenes.json` (scene list, sizes, fonts: Baloo 2 and Plus Jakarta Sans), `base.css`,
`shared.js` (the shot plan), `shared-1-kit.js` (backdrop painting and helpers), `shared-2-ratios.js`,
`scene-*.js`, `score*.js`. `assets.json` lists the pictures the scenes load by name;
`make-assets.py <dir>` rebuilds them from the repo's own photos and logos.

**To make it again:** ask Claude for a new Motion video and point it at this folder: upload the files
from `make-assets.py`, write each file as a module (`modules/<name>`, the night variant as a version), and
set `film/script` to `window.CUT = kit.scenes();`.
