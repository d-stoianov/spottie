"""Rebuild the ad's pictures from the repo's own photos and logos (see assets.json for names and sizes).

    python3 docs/brand/marketing/ad-video/make-assets.py <out-dir>

Photos are resized to 640 px JPEG with no metadata; logos are copied as they are.
"""
import os
import sys

from PIL import Image, ImageOps

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.."))
L = "apps/landing/public/landing/"  # Unsplash photos, see their README
S = "apps/api/seed/first-event/"  # demo sample photos, see SOURCES.md
PHOTOS = {
    "p-wedding.jpg": L + "wedding-dance.jpg", "p-birthday.jpg": L + "birthday-cake.jpg", "p-concert.jpg": L + "concert.jpg",
    "p-dance.jpg": L + "dance-floor.jpg", "p-toast.jpg": L + "toast-champagne.jpg", "p-picnic.jpg": L + "birthday-picnic.jpg",
    "p-tent.jpg": L + "party-tent.jpg", "p-laugh.jpg": L + "friends-laughing.jpg",
    "r1.jpg": S + "rooftop-group-selfie-01.jpg", "r2.jpg": S + "rooftop-toast-01.jpg", "r3.jpg": S + "rooftop-table-laughs-01.jpg",
    "r4.jpg": S + "rooftop-group-selfie-03.jpg", "r5.jpg": S + "rooftop-standing-cheers-01.jpg", "r6.jpg": S + "rooftop-table-selfie-01.jpg",
    "r7.jpg": S + "rooftop-guitar-table-01.jpg", "r8.jpg": S + "rooftop-wave-selfie-01.jpg", "r9.jpg": S + "rooftop-chat-drinks-01.jpg",
    "selfie.jpg": S + "rooftop-dusk-selfie-01.jpg",
}
LOGOS = {"lockup.png": "docs/brand/logo/spottie-lockup.png", "lockup-dark.png": "docs/brand/logo/spottie-lockup-dark.png", "mark.png": "docs/brand/logo/spottie-mark-512.png"}

out = sys.argv[1] if len(sys.argv) > 1 else "ad-assets"
os.makedirs(out, exist_ok=True)
for name, src in PHOTOS.items():
    im = ImageOps.exif_transpose(Image.open(os.path.join(ROOT, src))).convert("RGB")
    im.thumbnail((640, 640))
    im.save(os.path.join(out, name), "JPEG", quality=82, optimize=True)
# The selfie scene's camera: her face, cropped square from the full-size photo so it stays sharp in the circle.
im = Image.open(os.path.join(ROOT, S + "rooftop-wave-selfie-01.jpg")).convert("RGB")
im.crop((684, 340, 1124, 780)).save(os.path.join(out, "selfie-face.jpg"), "JPEG", quality=88, optimize=True)
for name, src in LOGOS.items():
    Image.open(os.path.join(ROOT, src)).save(os.path.join(out, name), "PNG")
print(f"wrote {len(PHOTOS) + len(LOGOS) + 1} files to {out}")
