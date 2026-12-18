# spottie design direction

The user picked two references (in `references/`) for **layout**. Any UI work must follow them. The first editorial version (beige paper, serif display type) was rejected outright.

**Brand overrides the references' colors and type.** Since the spottie rebrand (Navy · coral, see `docs/BRAND.md`), every violet/indigo, pastel sky/pink and Outfit detail in the notes below is replaced by:
- ink navy `#0f1f3d`, primary coral `#ff6f61` (coral text `#e04a3c`), soft coral `#fff0ee`, blush `#ffc7c0`, warm canvas `#fbf8f6`;
- the dark gallery is navy `#0d1526` (surfaces `#172137`, `#222e48`), not neutral gray;
- headings in Baloo 2 bold, body in Plus Jakarta Sans; buttons semibold, radius 12px (14px large);
- pastel tiles: `tile-coral`, `tile-navy`, `tile-peach`, `tile-sand`;
- the plan/upgrade card is a navy card with a peeking coral face, not a lavender gradient;
- guest and auth screens sit on a warm soft-coral backdrop; empty states use the logo mark as a mascot.

## 01-dashboard-light.png: the app shell and every management screen
- The app is a large white "window" with a ~28px radius and a faint neutral shadow. **Deviation from the reference:** the user doesn't want purple around the window, so the backdrop is a neutral light gray (`#f5f5f7` → `#ececf0`) instead of the reference's pink-to-violet gradient. Violet stays as the accent color for buttons, links and active states only.
- A left sidebar on white/very light lavender: a logo with a colorful mark, then a nav list (icon + label, ~15px). The active item is a white pill with an indigo icon and text. An "Upgrade to Pro" card sits at the bottom of the nav (lavender gradient, crown icon, white button), with Settings and Support below it.
- A top bar with a wide search field (white, hairline border, rounded), an indigo "+ New …" button (rounded-lg, not a full pill), a bell, and an avatar with name and role.
- The content is a grid of white cards: radius ~20px, hairline lavender-gray border, almost no shadow. Each card has a title (17–18px, semibold, ink) with an optional count chip and an indigo "See All" link on the right.
- Colored tiles use pastel gradients (sky blue, cyan, pink) with a white "N days left" chip, avatars, and a thin progress bar with a % value.
- Inline entity links are indigo text on a pale-blue chip background. Status dots: green check, red "!".
- A donut chart with a center number. Text: ink #1f1d2b, muted gray #6b6880. Primary: indigo/violet #5b4fd6–#6d5dfc.
- Type: Outfit for headings, Plus Jakarta Sans for body. Regular weight for body, semibold for titles. No serif.

## 02-photo-library-dark.png: photo browsing (album photos, guest results)
- A dark canvas (#1c1c1e), a top toolbar with a sidebar toggle and a "Back" button (dark gray rounded rectangles), and a centered title with a "42 Photos, 2 Videos" subtitle. Icon buttons (filter, info, more) sit on the right, plus a white "+" button that opens a dark popover menu.
- A breadcrumb row (Overview > Holidays > London) and a row of filter chips (dark gray rounded chips with an icon, operator and value; removable).
- A grid of 5 columns with large gaps. Each tile is a rounded-md image with a caption below: title (white, 14px medium) and date (gray, 12px). The selected tile gets a white 2px ring.
- Popovers: dark gray (#2c2c2e), rounded-lg, each row an icon + label + secondary value.

## 03-spottie-logo-in-context.png: the brand mark
The chosen "Navy · coral" peek mark on light and dark, as a favicon, and in the dashboard, guest and gallery screens. Use it to check logo size and color in new screens. Files to use are in `docs/brand/logo/`.

## Mapping onto spottie
- The dashboard, album overview, imports, settings and auth screens use the light shell from 01.
- The album photo library and the guest match results use the dark gallery from 02 (embedded as a dark panel in the light shell for owners, full-bleed for guests).
- The guest landing and selfie flow sit on the neutral backdrop, with a white card.
