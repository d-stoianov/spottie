# spottie marketing visuals

Rebuild with `node docs/brand/marketing/build.mjs` (needs Google Chrome and `apps/webapp` dependencies for the QR code). HTML sources are written to `src/`, PNGs at 2x next to this file.

| File | Size | Use |
|---|---|---|
| `og-image.png` | 1200x630 (@2x) | Link preview (Open Graph / Twitter card) |
| `email-hero.png` | 600x300 (@2x) | Launch email hero; exported as `apps/webapp/public/brand/email-hero.jpg`, which the email loads (re-export after a rebuild: `sips -s format jpeg -s formatOptions 84 docs/brand/marketing/email-hero.png --out apps/webapp/public/brand/email-hero.jpg`) |
| `social-post.png` | 1080x1080 (@2x) | Square social post |
| `table-card.png` | A6 portrait, 105x148 mm | Printable event table card; the QR is a sample link, regenerate per album |

The OG image and email hero share one lens (`lensScript` in `build.mjs`): an undistorted zoom on the face, fish-eye bend and vignette only at the rim, and the crowd blurring and darkening away from it. The landing hero uses the same look in CSS.

Photos are from `apps/landing/public/landing` (Unsplash License).
