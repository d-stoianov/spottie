# SpotMe design direction

The user picked two references (in `references/`). Any UI work must follow them. The first editorial version (beige paper, serif display type) was rejected outright.

## 01-dashboard-light.png: the app shell and every management screen
- The page sits on a soft pink-to-violet gradient backdrop. The app is a large white "window" on top, with ~28px radius and a faint border and glow.
- A left sidebar on white/very light lavender: a logo with a colorful mark, then a nav list (icon + label, ~15px). The active item is a white pill with an indigo icon and text. An "Upgrade to Pro" card sits at the bottom of the nav (lavender gradient, crown icon, white button), with Settings and Support below it.
- A top bar with a wide search field (white, hairline border, rounded), an indigo "+ New …" button (rounded-lg, not a full pill), a bell, and an avatar with name and role.
- The content is a grid of white cards: radius ~20px, hairline lavender-gray border, almost no shadow. Each card has a title (17–18px, semibold, ink) with an optional count chip and an indigo "See All" link on the right.
- Colored tiles use pastel gradients (sky blue, cyan, pink) with a white "N days left" chip, avatars, and a thin progress bar with a % value.
- Inline entity links are indigo text on a pale-blue chip background. Status dots: green check, red "!".
- A donut chart with a center number. Text: ink #1f1d2b, muted gray #6b6880. Primary: indigo/violet #5b4fd6–#6d5dfc.
- Type: a clean geometric sans (Inter/"SF"-like), regular weight for body, semibold for titles. No serif.

## 02-photo-library-dark.png: photo browsing (album photos, guest results)
- A dark canvas (#1c1c1e), a top toolbar with a sidebar toggle and a "Back" button (dark gray rounded rectangles), and a centered title with a "42 Photos, 2 Videos" subtitle. Icon buttons (filter, info, more) sit on the right, plus a white "+" button that opens a dark popover menu.
- A breadcrumb row (Overview > Holidays > London) and a row of filter chips (dark gray rounded chips with an icon, operator and value; removable).
- A grid of 5 columns with large gaps. Each tile is a rounded-md image with a caption below: title (white, 14px medium) and date (gray, 12px). The selected tile gets a white 2px ring.
- Popovers: dark gray (#2c2c2e), rounded-lg, each row an icon + label + secondary value.

## Mapping onto SpotMe
- The dashboard, album overview, imports, settings and auth screens use the light shell from 01.
- The album photo library and the guest match results use the dark gallery from 02 (embedded as a dark panel in the light shell for owners, full-bleed for guests).
- The guest landing and selfie flow sit on the gradient backdrop from 01, with a white card.
