# spot.me: brand

## Name
- The wordmark is always lowercase: **spot.me**. The dot is part of the mark and takes the accent color.
- In running text, URLs and code use **spotme**. Never write "SpotMe", "Spotme" or "SPOTME" in the UI.

## Logo
A vector mark with a **magnifying glass** whose lens contains a **person or face** (head and shoulders). It means "we search the crowd and find *you*."
- Source: `apps/web/src/components/ui.tsx` (`Mark`) and `apps/web/public/favicon.svg`. It is pure SVG with no raster assets.
- The lens is a white disc with a violet gradient ring and a person silhouette in the gradient. The handle runs at 45° toward the bottom right.
- Minimum size is 16px (favicon). Keep clear space of one lens radius around it.
- On dark backgrounds (gallery), use the same mark with the light wordmark.

## Color
Follows `docs/design/DESIGN.md` (reference 01 light dashboard, 02 dark library):
- Primary violet `#5b4fe0`, with a pink → violet → sky gradient (`#ff8ac2 → #8b7bff → #4fc3f7`) in the mark and on the backdrop.
- Ink `#1f1d2b` and muted `#6b6880` on white cards. Dark gallery `#1c1c1e`.

## Type
Inter: semibold for headings, regular for body. Use sentence case. No serif fonts.

## Photography (landing page)
Real people at real events: dance floors, weddings, toasts, birthday parties, festival crowds, conference networking. Candid, warm and joyful, with lots of faces. Source: licensed stock (Envato Elements: *party*, *wedding guests*, *event crowd*, *friends celebrating*). No obviously staged studio shots, no empty venues.
- Drop the licensed files into `apps/web/public/landing/` with the names in `apps/web/src/routes/Landing.tsx` (`PHOTOS`). The page falls back to gradient placeholders when a file is missing.
- Only commit images the license allows us to use on the web.

## Voice and slogans
Short, warm and a little playful. The enemy is **endless scrolling**; the hero is **you, found**.

Headlines:
- **Stop scrolling. Start spotting.**
- **2,000 photos. One selfie. All of you.**
- **Find yourself in every photo.**
- **You were there. We'll find you.**
- **Skip the scroll. Get your photos.**
- **The fastest way to find yourself, at least in photos.**
- **Every guest. Every photo. Found.**

Supporting lines:
- "Nobody wants to scroll through 1,847 photos to find the three they're in."
- "One selfie in, all your photos out."
- "Your face is the search bar."
- "From dance floor to download in under a second."
- "Party's over. Your photos aren't lost in the pile."

CTAs: "Try it free, no signup", "Find my photos", "Create an album", "Share the QR code".
