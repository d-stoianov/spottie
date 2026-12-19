import { useTranslation } from "react-i18next";
import { ArrowRight, Check, CheckCircle2, HardDrive, Lock, Share2, X, Download, FileArchive, FolderInput, FolderUp, Link2, QrCode, ScanFace } from "lucide-react";
import { siDropbox, siIcloud, siWhatsapp, siInstagram, siTelegram, type SimpleIcon } from "simple-icons";
import { useEffect, useRef, useState } from "react";
import { DEMO_LIFETIME_DAYS, DEMO_SAMPLE_PHOTOS, PLAN_LIMITS, PLAN_PRICING } from "@spottie/shared";
import { fmt, GoogleDriveLogo, GooglePhotosLogo, LanguageSwitcher, Logo, Mark } from "@spottie/ui";
import { appUrl, langPath } from "./urls";
import { Footer } from "./Footer";

/** Photos: public/landing (Unsplash License, see README there). Boxes are % [x1, y1, x2, y2], measured by the face worker. */
type Box = readonly [number, number, number, number];
interface Hero {
  src: string;
  alt: string;
  aspect: number;
  /** Vertical anchor of the cover crop, 0 = top, 1 = bottom. */
  focusY: number;
  /** Optional shift right, % of the photo width, so "you" clears the headline column. */
  shiftX?: number;
  you: Box;
  others: Box[];
}

/** Hero candidates; pick one with ?hero=<key> while choosing, then set DEFAULT_HERO. */
const HEROES: Record<string, Hero> = {
  crowd: {
    src: "/landing/hero-crowd.jpg",
    alt: "Guests at an evening event",
    aspect: 1.5,
    focusY: 0.62,
    you: [84.1, 64.0, 89.8, 75.4],
    others: [[46.5, 61.4, 51.9, 71.2], [62.2, 54.2, 67.2, 64.0], [34.1, 58.0, 38.9, 67.6], [95.5, 52.3, 99.4, 61.0], [17.9, 59.1, 22.2, 66.4]],
  },
  selfie: {
    src: "/landing/hero-selfie-group.jpg",
    alt: "Friends taking a group selfie at a party",
    aspect: 1.776,
    focusY: 0.5,
    you: [66.1, 41.0, 77.5, 60.5],
    others: [[45.0, 41.7, 58.1, 74.6], [19.3, 32.7, 32.1, 59.2], [33.1, 49.9, 41.2, 68.1], [53.8, 29.0, 60.1, 43.4], [39.3, 31.8, 44.5, 44.1]],
  },
  birthday: {
    src: "/landing/hero-birthday-cake.jpg",
    alt: "Friends in party hats around a birthday cake",
    aspect: 1.776,
    focusY: 0.5,
    you: [71.6, 53.9, 79.4, 75.5],
    others: [[40.2, 35.6, 49.2, 57.7], [27.4, 19.0, 36.8, 39.4], [53.3, 27.6, 62.2, 46.1], [25.4, 49.0, 33.5, 67.8], [62.7, 44.6, 70.4, 63.5]],
  },
  picnic: {
    src: "/landing/hero-birthday-picnic.jpg",
    alt: "Friends celebrating a birthday outdoors",
    aspect: 1.776,
    focusY: 0.4,
    you: [63.4, 26.4, 68.3, 43.1],
    others: [[31.2, 22.3, 36.9, 34.7], [52.7, 24.1, 57.0, 37.3], [10.9, 33.0, 15.0, 45.2]],
  },
  dance: {
    src: "/landing/hero-dance-floor.jpg",
    alt: "Friends dancing at a house party",
    aspect: 1.453,
    focusY: 0.34,
    shiftX: 16,
    you: [57.4, 23.1, 60.6, 30.1],
    others: [[47.6, 46.6, 54.3, 58.0], [9.4, 32.9, 14.0, 44.7], [34.7, 36.6, 38.5, 45.6], [29.5, 26.5, 33.6, 34.3], [13.5, 37.8, 16.9, 45.6]],
  },
};
const DEFAULT_HERO = "dance";

function useHero(): Hero {
  const key = (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("hero")) ?? DEFAULT_HERO;
  return HEROES[key] ?? HEROES[DEFAULT_HERO]!;
}

const WALL = [
  "dance-floor",
  "toast-bar",
  "wedding-group",
  "birthday-cake",
  "club-night",
  "party-tent",
  "selfie-group",
  "toast-champagne",
  "concert",
  "wedding-dance",
  "friends-laughing",
  "birthday-picnic",
  "dance-couple",
].map((n) => `/landing/${n}.jpg`);



/** spottie.co: the marketing site. Static; every action links into the app (app.spottie.co). */
export function Landing() {
  const { t, i18n } = useTranslation();
  const SLOGANS = t("landing.slogans", { returnObjects: true }) as string[];
  return (
    <div className="min-h-dvh bg-white">
      <div>
        <header className="glass sticky top-0 z-40 flex items-center justify-between gap-2 rounded-none px-4 py-3 shadow-none max-[359px]:px-3 sm:px-10">
          {/* Phones: the mark alone, tighter buttons and the short sign-up label, so long words (German, Ukrainian) fit in one row. */}
          <a href={langPath(i18n.resolvedLanguage ?? "en")} className="focus-ring shrink-0 rounded-lg" aria-label="spottie">
            <Mark className="size-8 min-[440px]:hidden" />
            <Logo className="max-[439px]:hidden" />
          </a>
          <nav className="flex shrink-0 items-center gap-1 sm:gap-2">
            <a href="#pricing" className="btn btn-md btn-ghost hidden sm:inline-flex">
              {t("landing.pricing.navLink")}
            </a>
            <a href={appUrl("/sign-in")} className="btn btn-md btn-ghost px-2.5 sm:px-4">
              {t("common.signIn")}
            </a>
            <a href={appUrl("/sign-up")} className="btn btn-md btn-primary px-3 max-[359px]:px-2.5 sm:px-4">
              <span className="sm:hidden">{t("common.signUpShort")}</span>
              <span className="hidden sm:inline">{t("common.signUp")}</span>
            </a>
            <LanguageSwitcher />
          </nav>
        </header>

        {/* ── Hero: the crowd, with spottie finding one guest ──────────────── */}
        <section>
          <div className="relative overflow-hidden bg-night">
            <HeroPhoto />
            <div className="relative flex min-h-[600px] flex-col justify-center px-6 py-20 sm:px-10 lg:min-h-[min(82dvh,820px)] lg:max-w-[58%]">
              <span className="glass-dark fade-up inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[13px] font-medium text-white">
                <span className="size-1.5 rounded-full bg-primary" /> {t("landing.badge")}
              </span>
              <h1 className="fade-up mt-5 text-5xl font-extrabold leading-[0.98] tracking-[-0.02em] text-white sm:text-[80px]">
                {t("landing.h1a")}
                <br />
                <span className="text-primary">{t("landing.h1b")}</span>
              </h1>
              <p className="fade-up mt-6 max-w-lg text-lg leading-relaxed text-white/80">
                {t("landing.lead")}
              </p>
              <div className="fade-up mt-8 flex flex-wrap items-center gap-4">
                <a href={appUrl("/demo")} className="btn btn-lg btn-primary">
                  {t("landing.cta")} <ArrowRight className="size-4" />
                </a>
                <a href="#how" className="btn btn-lg btn-night">
                  {t("landing.howLink")}
                </a>
              </div>
              <p className="fade-up mt-3 text-sm text-white/65">{t("landing.demoNote", { count: PLAN_LIMITS.DEMO.photosPerAlbum - DEMO_SAMPLE_PHOTOS, days: DEMO_LIFETIME_DAYS })}</p>
              <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/75">
                {(t("landing.trust", { returnObjects: true }) as string[]).map((item) => (
                  <li key={item} className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-4 text-primary" /> {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── Slogan marquee ───────────────────────────────────────────────── */}
        <div className="overflow-hidden border-b border-line bg-white py-4" aria-hidden>
          <div className="marquee flex w-max gap-10 whitespace-nowrap text-lg font-medium text-ink/70">
            {[...SLOGANS, ...SLOGANS].map((s, i) => (
              <span key={i} className="flex items-center gap-10">
                {s}
                <Mark className="size-5 opacity-80" />
              </span>
            ))}
          </div>
        </div>

        {/* ── Scroll vs spot ───────────────────────────────────────────────── */}
        <section className="grid items-center gap-10 px-6 py-20 sm:px-10 lg:grid-cols-[1fr_1.15fr]">
          <div className="max-w-lg">
            <p className="text-sm font-semibold text-coral">{t("landing.scrollKicker")}</p>
            <h2 className="mt-3 text-[44px] leading-[1.02]">
              {t("landing.scrollTitle")}
            </h2>
            <p className="mt-5 text-lg text-muted">
              {t("landing.scrollBody")}
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
            <EndlessScroll />
            <FoundPanel />
          </div>
        </section>

        {/* ── Events ───────────────────────────────────────────────────────── */}
        <section className="bg-canvas/70 px-6 py-20 sm:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-[44px] leading-[1.02]">{t("landing.eventsTitle")}</h2>
            <p className="mt-3 text-lg text-muted">{t("landing.eventsLead")}</p>
          </div>
          <div className="stagger mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["wedding-dance", "weddings"],
              ["dance-floor", "parties"],
              ["birthday-cake", "birthdays"],
              ["concert", "festivals"],
            ].map(([img, key]) => [img, t(`landing.events.${key}.title`), t(`landing.events.${key}.body`)]).map(([img, title, body]) => (
              <article key={title} className="lift group relative aspect-[3/4] overflow-hidden rounded-[var(--radius-card)] bg-night">
                <img src={`/landing/${img}.jpg`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-night/85 via-night/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <h3 className="text-2xl leading-tight">{title}</h3>
                  <p className="mt-1 text-sm text-white/80">{body}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <Integrations />

        <PhotoHome />

        {/* ── How it works ─────────────────────────────────────────────────── */}
        <section id="how" className="scroll-mt-20 px-6 py-20 sm:px-10">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-[44px] leading-[1.02]">{t("landing.howTitle")}</h2>
            <p className="mt-3 text-lg text-muted">{t("landing.howLead")}</p>
          </div>
          <div className="stagger mx-auto mt-12 grid max-w-6xl gap-5 md:grid-cols-3">
            <Step n={1} icon={FolderInput} title={t("landing.steps.bring.title")} body={t("landing.steps.bring.body")}>
              <div className="grid h-full grid-cols-3 grid-rows-2 gap-1.5">
                {WALL.slice(0, 6).map((src) => (
                  <img key={src} src={src} alt="" loading="lazy" className="size-full rounded-md object-cover" />
                ))}
              </div>
            </Step>
            <Step n={2} icon={QrCode} title={t("landing.steps.share.title")} body={t("landing.steps.share.body")}>
              <div className="relative h-full overflow-hidden rounded-xl">
                <img src="/landing/toast-champagne.jpg" alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
                <div className="absolute inset-0 bg-night/35" />
                <div className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-2xl bg-white p-3 shadow-xl">
                  <QrCode className="size-16 text-ink" strokeWidth={1.25} />
                  <span className="mt-1 whitespace-nowrap text-[11px] font-semibold text-ink">app.spottie.co/a/emma-liam</span>
                </div>
              </div>
            </Step>
            <Step n={3} icon={ScanFace} title={t("landing.steps.selfie.title")} body={t("landing.steps.selfie.body")}>
              <div className="h-full overflow-hidden rounded-xl">
                <BoxedPhoto
                  src="/landing/selfie-group.jpg"
                  aspect={16 / 9}
                  boxes={[{ box: [44.9, 41.7, 58.1, 74.7], label: t("landing.you") }, { box: [19.3, 32.8, 32.0, 59.3], muted: true }, { box: [66.1, 41.1, 77.3, 60.4], muted: true }]}
                />
              </div>
            </Step>
          </div>
        </section>

        <Pricing />

        {/* ── Closing CTA ──────────────────────────────────────────────────── */}
        <section className="bg-primary-soft px-6 py-20 sm:px-10">
          <div className="mx-auto max-w-xl rounded-[32px] bg-white px-6 py-14 text-center shadow-[0_30px_80px_-40px_rgb(224_74_60/0.45)] sm:px-12">
            <Mark className="mx-auto size-24" />
            <div className="mt-6">
              <h2 className="text-[40px] leading-[1.02] text-ink sm:text-5xl">{t("landing.closingTitle")}</h2>
              <p className="mt-4 text-lg text-muted">{t("landing.closingLead")}</p>
              <a href={appUrl("/demo")} className="btn btn-lg btn-primary mt-8">
                {t("landing.closingCta")} <ArrowRight className="size-4" />
              </a>
            </div>
          </div>
        </section>

        <Footer />
      </div>
    </div>
  );
}

/** Hero photo with detected-face boxes and a magnifier zoomed onto "you". */
function HeroPhoto() {
  const { t } = useTranslation();
  const HERO = useHero();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [x1, y1, x2, y2] = HERO.you;
  const cx = (x1 + x2) / 2;
  // The lens sits a little above the face's centre, so it frames hair and face rather than the chest.
  const cy = (y1 + y2) / 2 - (y2 - y1) * 0.18;
  const lens = 240;
  // Size the zoom so the face fills ~60% of the lens, whatever its size in the photo.
  const faceW = size ? ((x2 - x1) / 100) * size.w : 1;
  const zoom = Math.min(3.2, Math.max(1.3, (0.4 * lens) / faceW));
  const focusMask = `radial-gradient(circle at ${cx}% ${cy}%, #000 ${lens * 0.8}px, transparent ${lens * 2.4}px)`;

  return (
    // The image keeps its 3:2 ratio and is anchored so the lower crowd stays in view; overlays share its box.
    <div
      ref={ref}
      className="absolute inset-x-0 top-1/2"
      style={{ aspectRatio: String(HERO.aspect), transform: `translate(${HERO.shiftX ?? 0}%, -${Math.round(HERO.focusY * 100)}%)` }}
    >
      {/* Depth of field: the crowd softens and darkens away from the lens, like the brand's fish-eye visual. */}
      <img src={HERO.src} alt="" className="absolute inset-0 size-full scale-[1.02] object-cover blur-[3px]" aria-hidden />
      <img
        src={HERO.src}
        alt={t("landing.heroAlt")}
        className="absolute inset-0 size-full object-cover"
        style={{ maskImage: focusMask, WebkitMaskImage: focusMask }}
      />
      <div
        className="absolute inset-0"
        style={{ background: `radial-gradient(circle at ${cx}% ${cy}%, rgb(13 21 38 / 0) ${lens * 0.6}px, rgb(13 21 38 / 0.22) ${lens * 1.8}px, rgb(13 21 38 / 0.5) ${lens * 4.5}px)` }}
      />
      {/* When the photo is shifted right, fade its left edge into the night background (no visible seam). */}
      {HERO.shiftX ? (
        <div className="absolute inset-y-0 right-full w-[40%] translate-x-[30%] bg-gradient-to-r from-night from-60% to-transparent" />
      ) : null}
      {/* Darken under the headline; overlays below stay bright. */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0d1526]/92 via-[#0d1526]/55 to-transparent" />
      {HERO.others
        .filter((b) => (b[0] + b[2]) / 2 > 50)
        .map((b, i) => (
          <FaceBox key={i} box={b} muted />
        ))}
      {size && (
        // The lens sits on "you", like a lomo fish-eye shot: an even zoom on the face, the crowd curving
        // at the rim (FisheyeLens), a dark vignette inside and a soft dark shadow spreading around it.
        <div
          className="isolate absolute hidden sm:block"
          style={{ width: lens, height: lens, left: `calc(${cx}% - ${lens / 2}px)`, top: `calc(${cy}% - ${lens / 2}px)` }}
          aria-hidden
        >
          {/* A light shadow around the lens, fading into the photo. */}
          <span className="lens-halo pointer-events-none absolute -inset-[70%] -z-10 rounded-full" />
          {/* Flat zoom: what the prerendered page shows until the fish-eye canvas has drawn. */}
          <span
            className="lens-feather absolute inset-0 rounded-full"
            style={{
              backgroundImage: `url(${HERO.src})`,
              backgroundSize: `${size.w * zoom}px ${size.h * zoom}px`,
              backgroundPosition: `${-(cx / 100) * size.w * zoom + lens / 2}px ${-(cy / 100) * size.h * zoom + lens / 2}px`,
            }}
          />
          <FisheyeLens src={HERO.src} cx={cx} cy={cy} display={size} diameter={lens} zoom={zoom} />
          <span className="lens-vignette lens-feather absolute inset-0 rounded-full" />
          <span className="glass absolute left-[calc(100%+18px)] top-1/2 flex w-max -translate-y-1/2 items-center gap-2.5 rounded-2xl px-3.5 py-2.5">
            <Mark className="size-6" />
            <span className="leading-tight">
              <span className="block text-sm font-semibold text-ink">{t("landing.foundYou", { count: 14 })}</span>
              <span className="block text-xs text-muted">{t("landing.outOf", { total: fmt.n(1847), seconds: fmt.n(0.8) })}</span>
            </span>
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * A lomo fish-eye magnifier drawn on a canvas: the centre is an even `zoom` (the face stays natural)
 * and only the outer ring compresses, so the crowd curves away at the edge.
 * Client-only (runs in an effect); the prerendered page shows the flat zoom underneath.
 */
function FisheyeLens({ src, cx, cy, display, diameter, zoom }: { src: string; cx: number; cy: number; display: { w: number; h: number }; diameter: number; zoom: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let cancelled = false;
    const img = new Image();
    img.src = src;
    img.decode().then(() => {
      if (cancelled) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const N = Math.round(diameter * dpr);
      canvas.width = canvas.height = N;
      // Lomo fish-eye: an even zoom out to R0 (the face is never warped), then the view compresses toward
      // the rim: rs = r + A·(r − R0)², with rs = EDGE at the rim, i.e. the rim shows EDGE× the plain zoom.
      const R0 = 0.65;
      const EDGE = 1.6;
      const A = (EDGE - 1) / (1 - R0) ** 2;
      const scale = img.naturalWidth / display.w; // natural px per displayed px (the box keeps the photo's ratio)
      const srcR = ((diameter / 2 / zoom) * EDGE) * scale; // source radius at the rim, natural px
      const sx = (cx / 100) * img.naturalWidth - srcR;
      const sy = (cy / 100) * img.naturalHeight - srcR;
      // Undistorted source square, resampled to N×N.
      const flat = document.createElement("canvas");
      flat.width = flat.height = N;
      const fctx = flat.getContext("2d")!;
      fctx.drawImage(img, sx, sy, srcR * 2, srcR * 2, 0, 0, N, N);
      const from = fctx.getImageData(0, 0, N, N).data;
      const ctx = canvas.getContext("2d")!;
      const out = ctx.createImageData(N, N);
      const o = out.data;
      const h = N / 2;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const nx = (x + 0.5 - h) / h;
          const ny = (y + 0.5 - h) / h;
          const r2 = nx * nx + ny * ny;
          if (r2 > 1) continue;
          const r = Math.sqrt(r2);
          const rs = r <= R0 ? r : r + A * (r - R0) ** 2; // in units of the plain-zoom radius
          const f = r > 0 ? rs / r / EDGE : 1 / EDGE; // → fraction of the flat source square
          // Bilinear sample at the distorted position.
          const fx = Math.min(N - 1.001, Math.max(0, h + nx * f * h - 0.5));
          const fy = Math.min(N - 1.001, Math.max(0, h + ny * f * h - 0.5));
          const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
          const i00 = (y0 * N + x0) * 4, i10 = i00 + 4, i01 = i00 + N * 4, i11 = i01 + 4;
          const j = (y * N + x) * 4;
          for (let c = 0; c < 3; c++) {
            const top = from[i00 + c]! * (1 - tx) + from[i10 + c]! * tx;
            const bottom = from[i01 + c]! * (1 - tx) + from[i11 + c]! * tx;
            o[j + c] = top * (1 - ty) + bottom * ty;
          }
          // Soft anti-aliased edge.
          o[j + 3] = Math.min(255, Math.max(0, (1 - Math.sqrt(r2)) * h * 255));
        }
      }
      ctx.putImageData(out, 0, 0);
      canvas.style.opacity = "1";
    }, () => {});
    return () => {
      cancelled = true;
    };
  }, [src, cx, cy, display.w, display.h, diameter, zoom]);
  return <canvas ref={ref} className="lens-feather absolute inset-0 size-full rounded-full opacity-0 transition-opacity duration-500" />;
}

/** Cover-fits a photo of known aspect while keeping face boxes aligned with it. */
function BoxedPhoto({ src, aspect, boxes }: { src: string; aspect: number; boxes: { box: readonly number[]; label?: string; muted?: boolean }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWide(e!.contentRect.width / e!.contentRect.height < aspect));
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);
  return (
    <div ref={ref} className="relative size-full overflow-hidden">
      <div
        className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${wide ? "h-full" : "w-full"}`}
        style={{ aspectRatio: String(aspect) }}
      >
        <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full" />
        {boxes.map((b, i) => (
          <FaceBox key={i} {...b} />
        ))}
      </div>
    </div>
  );
}

function FaceBox({ box, muted, label }: { box: readonly number[]; muted?: boolean; label?: string }) {
  const [x1, y1, x2, y2] = box as [number, number, number, number];
  return (
    <span
      className={`absolute rounded-md border-2 ${muted ? "border-white/45" : "border-primary shadow-[0_0_0_3px_rgba(255,111,97,0.3)]"}`}
      style={{ left: `${x1}%`, top: `${y1}%`, width: `${x2 - x1}%`, height: `${y2 - y1}%` }}
      aria-hidden
    >
      {label && <span className="absolute -top-6 left-0 rounded-md bg-primary px-1.5 py-0.5 text-[11px] font-bold text-white">{label}</span>}
    </span>
  );
}

function EndlessScroll() {
  const { t } = useTranslation();
  const cols = [WALL.slice(0, 7), WALL.slice(6).concat(WALL.slice(0, 1))];
  return (
    <div className="relative h-[460px] overflow-hidden rounded-[var(--radius-card)] border border-line bg-white p-3">
      <div className="grid h-full grid-cols-2 gap-2">
        {cols.map((col, c) => (
          <div key={c} className="overflow-hidden">
            <div className={`${c ? "scroll-up-slow" : "scroll-up"} space-y-2`}>
              {[...col, ...col].map((src, i) => (
                <img key={i} src={src} alt="" loading="lazy" className="aspect-[4/5] w-full rounded-lg object-cover opacity-80 saturate-[0.7]" />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-white to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white to-transparent" />
      <span className="absolute left-1/2 top-4 -translate-x-1/2 rounded-lg bg-night/85 px-2.5 py-1 text-xs font-medium text-white backdrop-blur">
        {t("landing.photoOf", { n: fmt.n(412), total: fmt.n(1847) })}
      </span>
      <p className="absolute inset-x-0 bottom-4 text-center text-sm font-medium text-muted">{t("landing.scrollSquint")}</p>
    </div>
  );
}

function FoundPanel() {
  const { t } = useTranslation();
  const found = [
    ["/landing/selfie-group.jpg", 16 / 9, [44.9, 41.7, 58.1, 74.7]],
    ["/landing/birthday-cake.jpg", 16 / 9, [40.1, 35.6, 49.1, 57.8]],
    ["/landing/friends-laughing.jpg", 3 / 2, [52.5, 39.6, 61.0, 53.8]],
    ["/landing/dance-floor.jpg", 1600 / 1100, [47.6, 46.6, 54.2, 58.0]],
  ] as const;
  return (
    <div className="flex h-[460px] flex-col rounded-[var(--radius-card)] bg-night p-4 text-night-text">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-[family-name:var(--font-display)] text-[19px] font-bold leading-tight">{t("landing.youreIn", { count: 4 })}</p>
          <p className="text-xs text-night-muted">{t("landing.foundByOne")}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-white">
          <Download className="size-3.5" /> {t("landing.downloadAll")}
        </span>
      </div>
      <div className="mt-4 grid flex-1 grid-cols-2 gap-2">
        {found.map(([src, aspect, box]) => (
          <div key={src} className="overflow-hidden rounded-lg">
            <BoxedPhoto src={src} aspect={aspect} boxes={[{ box }]} />
          </div>
        ))}
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-xs text-night-muted">
        <CheckCircle2 className="size-3.5 text-ok" /> {t("landing.matchedIn", { seconds: fmt.n(0.8) })}
      </p>
    </div>
  );
}

function Step({ n, icon: Icon, title, body, children }: { n: number; icon: typeof ScanFace; title: string; body: string; children: React.ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className="lift flex flex-col rounded-[var(--radius-card)] border border-line bg-white p-5">
      <div className="h-48">{children}</div>
      <div className="mt-5 flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-xl bg-primary-soft text-coral">
          <Icon className="size-4" strokeWidth={2} />
        </span>
        <span className="text-[13px] font-semibold text-coral">{t("landing.step", { n })}</span>
      </div>
      <h3 className="mt-2 text-[22px] leading-tight">{title}</h3>
      <p className="mt-1 text-[15px] text-muted">{body}</p>
    </div>
  );
}

/**
 * Where photos come from: every source here is implemented (apps/api/src/imports).
 * Brand marks: Google's original multicolour logos, Simple Icons (CC0) for the rest; used to say "works with", not an endorsement.
 */
type Source = { key: string; icon: SimpleIcon | typeof FolderUp | typeof GoogleDriveLogo };

const SOURCES: Source[] = [
  { key: "drive", icon: GoogleDriveLogo },
  { key: "gphotos", icon: GooglePhotosLogo },
  { key: "dropbox", icon: siDropbox },
  { key: "icloud", icon: siIcloud },
  { key: "computer", icon: FolderUp },
  { key: "zip", icon: FileArchive },
];

function SourceIcon({ icon }: { icon: Source["icon"] }) {
  if ("path" in icon) {
    return (
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <path d={icon.path} fill={`#${icon.hex}`} />
      </svg>
    );
  }
  if (icon === GoogleDriveLogo || icon === GooglePhotosLogo) {
    const BrandLogo = icon;
    return <BrandLogo className="size-6" />;
  }
  const I = icon as typeof FolderUp;
  return <I className="size-6 text-coral" strokeWidth={1.75} />;
}

function Integrations() {
  const { t } = useTranslation();
  return (
    <section className="px-6 py-20 sm:px-10">
      <div className="mx-auto grid max-w-6xl items-start gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <p className="text-sm font-semibold text-coral">{t("landing.integrations.kicker")}</p>
          <h2 className="mt-3 text-[44px] leading-[1.02]">{t("landing.integrations.title")}</h2>
          <p className="mt-4 text-lg text-muted">
            {t("landing.integrations.body")}
          </p>
          <div className="mt-8 rounded-[var(--radius-card)] border border-line bg-white p-5">
            <p className="text-sm font-medium text-ink">{t("landing.integrations.shareAnywhere")}</p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-muted">
              {[siWhatsapp, siTelegram, siInstagram].map((ic) => (
                <span key={ic.slug} className="inline-flex items-center gap-2 rounded-lg bg-canvas px-3 py-1.5">
                  <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
                    <path d={ic.path} fill={`#${ic.hex}`} />
                  </svg>
                  {ic.title}
                </span>
              ))}
              <span className="inline-flex items-center gap-2 rounded-lg bg-canvas px-3 py-1.5">
                <QrCode className="size-4 text-ink" /> {t("landing.integrations.qr")}
              </span>
            </div>
          </div>
        </div>
        <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SOURCES.map((src) => (
            <div key={src.key} className="lift rounded-2xl border border-line bg-white p-4">
              <span className="grid size-11 place-items-center rounded-xl bg-canvas">
                <SourceIcon icon={src.icon} />
              </span>
              <p className="mt-4 font-semibold text-ink">{t(`landing.integrations.sources.${src.key}.name`)}</p>
              <p className="mt-0.5 text-[13px] text-muted">{t(`landing.integrations.sources.${src.key}.note`, { gb: fmt.n(PLAN_LIMITS.PRO.zipImportGb) })}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/**
 * spottie as the place event photos live, not only a search: storage, sharing and privacy, and a
 * side-by-side with the usual shared Drive folder it replaces.
 */
function PhotoHome() {
  const { t } = useTranslation();
  const storage = fmt.n(PLAN_PRICING.PRO.storageGb);
  const drive = t("landing.home.compare.drive", { returnObjects: true }) as string[];
  const ours = t("landing.home.compare.spottie", { returnObjects: true, storage }) as string[];
  const features = [
    ["storage", HardDrive],
    ["sharing", Share2],
    ["private", Lock],
  ] as const;
  return (
    <section id="storage" className="scroll-mt-20 px-6 py-20 sm:px-10">
      <div className="mx-auto grid max-w-6xl items-start gap-12 lg:grid-cols-[0.95fr_1.05fr]">
        <div>
          <p className="text-sm font-semibold text-coral">{t("landing.home.kicker")}</p>
          <h2 className="mt-3 text-[44px] leading-[1.02]">{t("landing.home.title")}</h2>
          <p className="mt-4 text-lg text-muted">{t("landing.home.body")}</p>
          <ul className="mt-8 space-y-5">
            {features.map(([key, Icon]) => (
              <li key={key} className="flex gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-soft text-coral">
                  <Icon className="size-5" strokeWidth={2} />
                </span>
                <span>
                  <span className="block font-semibold text-ink">{t(`landing.home.features.${key}.title`)}</span>
                  <span className="mt-0.5 block text-[15px] text-muted">{t(`landing.home.features.${key}.body`, { storage })}</span>
                </span>
              </li>
            ))}
          </ul>
          <a href={appUrl("/sign-up")} className="btn btn-lg btn-primary mt-9">
            {t("landing.home.cta")} <ArrowRight className="size-4" />
          </a>
        </div>

        {/* Side by side: what guests and hosts get from a shared folder, and from a spottie album.
            Phones stack each row instead: the spottie answer first, the folder's below it, smaller. */}
        <div className="overflow-hidden rounded-[28px] border border-line bg-white lg:sticky lg:top-24">
          <div className="grid border-b border-line text-sm font-semibold sm:grid-cols-2">
            <p className="flex items-center gap-2 bg-canvas px-5 py-4 text-muted max-sm:hidden sm:px-6">
              <GoogleDriveLogo className="size-5 shrink-0 opacity-70 grayscale" /> {t("landing.home.compare.driveTitle")}
            </p>
            <p className="flex items-center gap-2 px-5 py-4 text-ink sm:px-6">
              <Mark className="size-5 shrink-0" />
              <span>
                {t("landing.home.compare.spottieTitle")}
                <span className="font-medium text-muted sm:hidden"> · {t("landing.home.compare.driveTitle")}</span>
              </span>
            </p>
          </div>
          <ul className="divide-y divide-line">
            {drive.map((d, i) => (
              <li key={d} className="grid text-[14.5px] leading-snug sm:grid-cols-2">
                <span className="flex gap-2.5 bg-canvas px-5 py-4 text-muted max-sm:order-last max-sm:bg-transparent max-sm:pb-4 max-sm:pt-0 max-sm:text-[13px] sm:px-6">
                  <X className="mt-0.5 size-4 shrink-0 text-muted/70" strokeWidth={2.5} /> {d}
                </span>
                <span className="flex gap-2.5 px-5 py-4 text-ink max-sm:pb-1.5 sm:px-6">
                  <Check className="mt-0.5 size-4 shrink-0 text-coral" strokeWidth={2.75} /> {ours[i]}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Free with limits, or Pro for full access with storage you can grow (packages/shared/src/plans.ts). */
function Pricing() {
  const { t } = useTranslation();
  const free = PLAN_LIMITS.FREE;
  const pro = PLAN_LIMITS.PRO;
  const storage = fmt.n(PLAN_PRICING.PRO.storageGb);
  const freeFeatures = t("landing.pricing.free.features", { returnObjects: true, albums: fmt.n(free.albums), photos: fmt.n(free.photosPerAlbum), mb: fmt.n(free.maxPhotoMb), storage: fmt.storage(free.storageGb) }) as string[];
  const proFeatures = t("landing.pricing.pro.features", { returnObjects: true, mb: fmt.n(pro.maxPhotoMb), storage, zip: fmt.n(pro.zipImportGb), download: fmt.n(pro.zipDownloadGb) }) as string[];
  const Price = ({ eur, dark }: { eur: number; dark?: boolean }) => (
    <p className="mt-5 flex items-baseline gap-1.5">
      <span className="font-[family-name:var(--font-display)] text-5xl font-extrabold leading-none tracking-[-0.02em]">{fmt.eur(eur)}</span>
      <span className={`text-[15px] ${dark ? "text-white/60" : "text-muted"}`}>{t("landing.pricing.perMonth")}</span>
    </p>
  );
  return (
    <section id="pricing" className="scroll-mt-20 bg-canvas/70 px-6 py-20 sm:px-10">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-semibold text-coral">{t("landing.pricing.kicker")}</p>
        <h2 className="mt-3 text-[44px] leading-[1.02]">{t("landing.pricing.title")}</h2>
        <p className="mt-3 text-lg text-muted">{t("landing.pricing.lead")}</p>
      </div>
      <div className="mx-auto mt-12 grid max-w-4xl gap-5 md:grid-cols-2">
        <div className="flex flex-col rounded-[28px] border border-line bg-white p-7">
          <h3 className="text-2xl leading-tight">{t("landing.pricing.free.name")}</h3>
          <p className="mt-1 text-[15px] text-muted">{t("landing.pricing.free.note")}</p>
          <Price eur={PLAN_PRICING.FREE.eurPerMonth} />
          <ul className="mt-6 flex-1 space-y-3 text-[15px]">
            {freeFeatures.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check className="mt-0.5 size-[18px] shrink-0 text-coral" strokeWidth={2.5} /> {f}
              </li>
            ))}
          </ul>
          <a href={appUrl("/sign-up")} className="btn btn-lg btn-secondary mt-8 w-full">
            {t("landing.pricing.free.cta")}
          </a>
        </div>

        <div className="peek relative flex flex-col overflow-hidden rounded-[28px] bg-ink p-7 pb-16 text-white">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-2xl leading-tight">{t("landing.pricing.pro.name")}</h3>
            <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-bold">{t("landing.pricing.pro.badge")}</span>
          </div>
          <p className="mt-1 text-[15px] text-white/65">{t("landing.pricing.pro.note")}</p>
          <Price eur={PLAN_PRICING.PRO.eurPerMonth} dark />
          <ul className="mt-6 flex-1 space-y-3 text-[15px]">
            {proFeatures.map((f) => (
              <li key={f} className="flex gap-2.5">
                <Check className="mt-0.5 size-[18px] shrink-0 text-primary" strokeWidth={2.5} /> {f}
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-start gap-2.5 rounded-2xl bg-white/[0.07] px-3.5 py-3 text-[14px] text-white/80">
            <HardDrive className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2} />
            {t("landing.pricing.pro.moreSpace", { storage, extraPrice: fmt.eur(PLAN_PRICING.EXTRA_STORAGE.eurPerMonth), extraGb: fmt.n(PLAN_PRICING.EXTRA_STORAGE.storageGb) })}
          </p>
          <a href={appUrl("/settings?upgrade=pro")} className="btn btn-lg btn-primary relative z-10 mt-6 w-full">
            {t("landing.pricing.pro.cta")} <ArrowRight className="size-4" />
          </a>
          {/* The logo's face peeking up from the bottom of the Pro card. */}
          <span className="peek-face pointer-events-none absolute -bottom-12 left-1/2 size-24 -translate-x-1/2 rounded-full bg-primary" aria-hidden>
            <span className="absolute left-[28%] top-[15%] size-3 rounded-full bg-ink" />
            <span className="absolute right-[28%] top-[15%] size-3 rounded-full bg-ink" />
          </span>
        </div>
      </div>
    </section>
  );
}
