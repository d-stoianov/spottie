import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Download, FolderInput, QrCode, ScanFace, Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { AlbumDto } from "@spotme/shared";
import { Button, Chip, ErrorNote, Logo, Mark } from "@/components/ui";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { useMe } from "@/lib/queries";

/**
 * Event photography for the landing page: real people at parties, weddings and
 * events (licensed stock, see docs/BRAND.md). Files live in public/landing/;
 * a missing file falls back to a gradient tile, so the layout never breaks.
 */
const PHOTOS = {
  hero: { src: "/landing/hero-party.jpg", alt: "Friends dancing at a party" },
  wall: [
    { src: "/landing/party-1.jpg", alt: "Guests raising glasses at a party" },
    { src: "/landing/wedding-1.jpg", alt: "Wedding guests celebrating" },
    { src: "/landing/party-2.jpg", alt: "Friends laughing on the dance floor" },
    { src: "/landing/event-1.jpg", alt: "People at an evening event" },
    { src: "/landing/party-3.jpg", alt: "Birthday party with confetti" },
    { src: "/landing/wedding-2.jpg", alt: "Bride and guests dancing" },
    { src: "/landing/party-4.jpg", alt: "Group selfie at a celebration" },
    { src: "/landing/party-5.jpg", alt: "Crowd at a festival" },
    { src: "/landing/party-6.jpg", alt: "Friends toasting at dinner" },
    { src: "/landing/party-7.jpg", alt: "Dance floor under party lights" },
    { src: "/landing/party-8.jpg", alt: "Guests at a rooftop party" },
    { src: "/landing/party-9.jpg", alt: "Friends hugging at an event" },
  ],
};

const FALLBACKS = [
  "from-[#f6b8a8] via-[#e07a9f] to-[#6d5fa6]",
  "from-[#ffd6a5] via-[#f4978e] to-[#b5179e]",
  "from-[#a0c4ff] via-[#9b8cff] to-[#5b4fe0]",
  "from-[#fbc2eb] via-[#c9a7f5] to-[#7d6bf5]",
  "from-[#ffe29f] via-[#ffa99f] to-[#ff719a]",
  "from-[#84fab0] via-[#8fd3f4] to-[#7d6bf5]",
];

function EventPhoto({ src, alt, i, className = "" }: { src: string; alt: string; i: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br ${FALLBACKS[i % FALLBACKS.length]} ${className}`}>
      {failed ? (
        <Crowd i={i} />
      ) : (
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover" />
      )}
    </div>
  );
}

/** Placeholder silhouettes so a missing photo still reads as "people at an event". */
function Crowd({ i }: { i: number }) {
  const people = [
    [18, 62, 11],
    [42, 55, 13],
    [68, 60, 12],
    [86, 66, 10],
  ];
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full opacity-40" aria-hidden>
      {people.map(([x, y, r], k) => (
        <g key={k} fill="#fff" opacity={k === i % 4 ? 0.95 : 0.55}>
          <circle cx={x} cy={y! - r! * 1.4} r={r! * 0.62} />
          <path d={`M${x! - r! * 1.25} 100 C${x! - r! * 1.2} ${y! - r! * 0.3} ${x! + r! * 1.2} ${y! - r! * 0.3} ${x! + r! * 1.25} 100Z`} />
        </g>
      ))}
    </svg>
  );
}

export function Landing() {
  const { data: me } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const tryDemo = async () => {
    if (me) return navigate("/app");
    setBusy(true);
    setError(null);
    try {
      const res = await authClient.signIn.anonymous();
      if (res.error) throw new Error(res.error.message ?? "Could not start the demo");
      const album = await api<AlbumDto>("/albums", { method: "POST", json: { name: "My first event" } });
      await qc.invalidateQueries({ queryKey: ["me"] });
      navigate(`/app/albums/${album.id}`);
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <div className="backdrop min-h-dvh p-3 sm:p-6 lg:p-10">
      <div className="window mx-auto max-w-[1480px] overflow-hidden">
        <header className="flex items-center justify-between border-b border-line px-6 py-5 sm:px-10">
          <Logo />
          <nav className="flex items-center gap-2">
            {me && !me.isAnonymous ? (
              <Link to="/app" className="focus-ring inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/sign-in" className="focus-ring inline-flex h-10 items-center rounded-xl px-4 text-sm font-medium text-ink hover:bg-canvas">
                  Sign in
                </Link>
                <Link to="/sign-up" className="focus-ring inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover">
                  Sign up free
                </Link>
              </>
            )}
          </nav>
        </header>

        {/* Hero */}
        <section className="grid items-center gap-12 px-6 py-14 sm:px-10 lg:grid-cols-[0.95fr_1.05fr] lg:py-20">
          <div className="fade-up max-w-xl">
            <Chip>For weddings, parties & events</Chip>
            <h1 className="mt-5 text-5xl font-semibold leading-[1.05] tracking-[-0.03em] text-ink sm:text-6xl">
              Stop scrolling.
              <br />
              <span className="bg-gradient-to-r from-[#ff6fb5] via-[#7d6bf5] to-[#3fb6f0] bg-clip-text text-transparent">Start spotting.</span>
            </h1>
            <p className="mt-6 text-lg leading-relaxed text-muted">
              2,000 photos. One selfie. All of you. spot.me finds every photo you're in at the party, the wedding or the conference, so nobody has to
              scroll through the whole album again.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Button size="lg" onClick={tryDemo} loading={busy}>
                Try it free, no signup <ArrowRight className="size-4" />
              </Button>
              <span className="text-sm text-muted">Demo album · up to 50 photos</span>
            </div>
            <div className="mt-4">
              <ErrorNote error={error} />
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
              {["Guests need no app or account", "Selfies are never stored", "Matches in under a second"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <CheckCircle2 className="size-4 fill-ok text-white" /> {t}
                </li>
              ))}
            </ul>
          </div>
          <HeroWall />
        </section>

        {/* Scroll vs spot */}
        <section className="border-t border-line bg-canvas/60 px-6 py-16 sm:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">You were there. We'll find you.</h2>
            <p className="mt-3 text-lg text-muted">Nobody wants to scroll through 1,847 photos to find the three they're in.</p>
          </div>
          <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-2">
            <div className="rounded-[var(--radius-card)] border border-line bg-white p-6">
              <p className="text-sm font-medium text-muted">The old way</p>
              <p className="mt-1 text-xl font-semibold">Scroll, squint, repeat</p>
              <div className="relative mt-5 h-56 overflow-hidden rounded-xl">
                <div className="grid grid-cols-4 gap-1.5">
                  {PHOTOS.wall.concat(PHOTOS.wall).map((p, i) => (
                    <EventPhoto key={i} {...p} i={i} className="aspect-square rounded-md opacity-70 grayscale-[35%]" />
                  ))}
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-white to-transparent" />
                <span className="absolute right-3 top-3 rounded-md bg-night/80 px-2 py-1 text-xs font-medium text-white">Photo 412 of 1,847</span>
              </div>
            </div>
            <div className="rounded-[var(--radius-card)] border border-line bg-white p-6">
              <p className="text-sm font-medium text-primary">With spot.me</p>
              <p className="mt-1 text-xl font-semibold">One selfie in, all your photos out</p>
              <div className="mt-5 h-56 rounded-xl bg-night p-4">
                <div className="flex items-center justify-between text-night-text">
                  <span className="text-sm font-semibold">You're in 3 photos</span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-night">
                    <Download className="size-3.5" /> Download all
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {PHOTOS.wall.slice(1, 4).map((p, i) => (
                    <EventPhoto key={i} {...p} i={i + 1} className="aspect-[4/5] rounded-md" />
                  ))}
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-night-muted">
                  <CheckCircle2 className="size-3.5 text-ok" /> Found in 0.8 seconds
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="px-6 py-16 sm:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Your face is the search bar</h2>
            <p className="mt-3 text-lg text-muted">From dance floor to download in three steps.</p>
          </div>
          <div className="mx-auto mt-10 grid max-w-5xl gap-5 md:grid-cols-3">
            {[
              [FolderInput, "1. Bring the photos", "Drag in the whole event, upload a zip, or import a Google Drive folder. Thousands at a time."],
              [QrCode, "2. Share one link", "Put the QR code on the tables or the big screen, or drop the link in the group chat."],
              [ScanFace, "3. Guests take a selfie", "Everyone gets only the photos they're in, ready to download. No app, no account."],
            ].map(([Icon, title, body]) => {
              const I = Icon as typeof ScanFace;
              return (
                <div key={title as string} className="rounded-[var(--radius-card)] border border-line bg-white p-6">
                  <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                    <I className="size-5" strokeWidth={1.75} />
                  </span>
                  <h3 className="mt-4 font-semibold">{title as string}</h3>
                  <p className="mt-1 text-[15px] text-muted">{body as string}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Closing CTA over photos */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 grid grid-cols-6 gap-1 opacity-90">
            {PHOTOS.wall.map((p, i) => (
              <EventPhoto key={i} {...p} i={i} className="h-full min-h-40" />
            ))}
          </div>
          <div className="absolute inset-0 bg-gradient-to-r from-[#2a1f5c]/90 via-[#4b3aa8]/80 to-[#2a1f5c]/90" />
          <div className="relative mx-auto max-w-2xl px-6 py-20 text-center text-white">
            <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">Party's over. Your photos aren't lost in the pile.</h2>
            <p className="mt-4 text-lg text-white/80">Every guest. Every photo. Found.</p>
            <Button size="lg" variant="white" className="mt-8" onClick={tryDemo} loading={busy}>
              Try it free, no signup <ArrowRight className="size-4" />
            </Button>
          </div>
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-muted sm:px-10">
          <Logo className="scale-90" />
          <span>Find yourself in every photo. Selfies are never stored.</span>
        </footer>
      </div>
    </div>
  );
}

/** Photo wall with a magnifier "spotting" one guest (brand idea: search the crowd, find you). */
function HeroWall() {
  const tiles = PHOTOS.wall.slice(0, 9);
  return (
    <div className="fade-up relative" style={{ animationDelay: "100ms" }}>
      <div className="grid grid-cols-3 gap-3">
        {tiles.map((p, i) => (
          <EventPhoto
            key={p.src}
            {...p}
            i={i}
            className={`rounded-2xl ${i === 4 ? "aspect-[4/5] ring-4 ring-white shadow-xl shadow-[#4c2e8c]/30" : "aspect-[4/5] opacity-55 saturate-50"} ${i % 3 === 1 ? "translate-y-6" : ""}`}
          />
        ))}
      </div>

      {/* Magnifier over the spotted photo */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[38%]" aria-hidden>
        <div className="relative">
          <div className="size-40 rounded-full border-[6px] border-white/95 shadow-[0_10px_40px_rgba(76,46,140,0.45)] ring-2 ring-[#7d6bf5]/60 backdrop-brightness-110 sm:size-48" />
          <div className="absolute -bottom-10 -right-10 h-5 w-20 origin-left rotate-45 rounded-full bg-gradient-to-r from-white to-[#e9e5ff] shadow-lg" />
          <div className="absolute inset-[30%] rounded-lg border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0)]" />
        </div>
      </div>

      <div className="absolute -bottom-6 left-2 flex items-center gap-3 rounded-2xl border border-line bg-white p-3 pr-5 shadow-xl shadow-[#4c2e8c]/15 sm:left-6">
        <span className="grid size-11 place-items-center rounded-full bg-primary-soft">
          <Mark className="size-7" />
        </span>
        <div>
          <p className="text-[15px] font-semibold">Found you in 14 photos</p>
          <p className="text-[13px] text-muted">out of 1,847 · 0.8s</p>
        </div>
      </div>
      <div className="absolute -top-4 right-2 hidden items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[13px] text-muted shadow-lg sm:flex">
        <Search className="size-4 text-primary" /> Scanning 1,847 faces…
      </div>
    </div>
  );
}
