# spottie: brand

## Name
- The wordmark is always lowercase: **spottie**, set in heavy Baloo 2 in navy (white on dark).
- The product, code, packages (`@spottie/*`), repo and mail domain (`spottie.co`) all use **spottie**. The project was called spot.me before December 2026. Never write "Spottie" or "SPOTTIE" in the UI.

## Logo: "the peek"
A navy rounded-square photo tile sitting on a small stack of coral photos (tilted 7° and 14° behind it). A coral face **peeks up from the bottom edge** of the tile, eyes only. It means "you're somewhere in the pile, and we spotted you."
- Source: `packages/ui/src/ui.tsx` (`Mark`, `BRAND`) and `apps/webapp/public/favicon.svg`. Pure SVG in the app. Export files (SVG mark, PNG mark and lockups, light and dark) live in `docs/brand/logo/`; the chosen option in context is `docs/design/references/03-spottie-logo-in-context.png`.
- Colors: tile navy `#0f1f3d`, face and front card coral `#ff6f61`, back card blush `#ffc7c0`, eye pupils in the tile color with white highlights.
- On dark backgrounds use `<Mark dark />`: the tile lightens to `#313e58` so it separates from the navy gallery.
- The face bobs up slightly on hover (`.peek-face`); it is still with reduced motion.
- Minimum size is 16px (favicon). The mark works alone as the app icon and as the mascot in empty states.

## Color
- **Navy** `#0f1f3d` is the ink: headings, body text, the logo tile, dark cards (plan card). Muted `#5b6580`, subtle `#98a0b4`.
- **Coral** `#ff6f61` is every action: primary buttons, active nav, progress, face boxes, highlights. Hover `#f0584a`. Coral *text* on white uses the deeper `#e04a3c` (`text-coral`) so it stays readable.
- **Blush** `#ffc7c0` and soft coral `#fff0ee` for backgrounds, chips and the guest backdrop.
- Canvas `#fbf8f6` (warm off-white), hairlines `#f0e8e4`.
- **Navy gallery** `#0d1526` for photo browsing, guest results and the landing hero.
- No violet, no pink-to-sky gradients: that was the old spot.me look.

## Type
**Baloo 2** (bold/extrabold) for the wordmark and every heading: rounded, friendly, a little chunky. **Plus Jakarta Sans** for body and UI (regular to semibold). Both from Google Fonts. Neither has Cyrillic, so Russian and Ukrainian use **Nunito** (extrabold) for headings and **Manrope** for body; the wordmark stays Baloo 2. Sentence case. No serif fonts.

## Photography (landing page)
Real people at real events: dance floors, weddings, toasts, birthday parties, festival crowds, conference networking. Candid, warm and joyful, with lots of faces. Source: licensed stock (Envato Elements: *party*, *wedding guests*, *event crowd*, *friends celebrating*). No obviously staged studio shots, no empty venues.
- The current photos are free Unsplash photos (Unsplash License), listed with their sources in `apps/landing/public/landing/README.md`. Photos of minors are deliberately excluded.
- Face boxes and the hero magnifier use coordinates measured by our own face worker. Re-measure them when you swap a photo (see that README). To upgrade to licensed Envato photos, replace the files and keep the names.
- Only commit images the license allows us to use on the web.
- The demo album's sample set (`apps/api/seed/first-event/`, Pexels License) is one warm, golden-hour rooftop party where the same people appear again and again. Any replacement set must keep both: the brand's warm palette, and recurring, clearly visible faces so a demo selfie match has something to find. Don't present these people as real spottie customers.

## Voice and slogans
Short, warm and a little playful. The enemy is **endless scrolling**; the hero is **you, found**.

Headlines:
- **Stop scrolling. Start spotting.**
- **Every photo of the night. One selfie.**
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
