import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Crown, Images, LayoutGrid, LifeBuoy, LogOut, Plus, Search, Settings } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { PLAN_PRICING, type MeDto } from "@spottie/shared";
import { authClient } from "@/lib/auth";
import { LANDING_URL } from "@/lib/urls";
import { fmt } from "@/i18n";
import { identifyUser, LanguageSwitcher, resetAnalytics } from "@spottie/ui";
import { useMe } from "@/lib/queries";
import { PRO_MAILTO, useBilling } from "@/lib/billing";
import { Avatar, ButtonLink, Logo, PageSpinner } from "./ui";

/** Re-mounts on navigation so each page plays the enter transition. */
function PageTransition() {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="page-in">
      <Outlet />
    </div>
  );
}

export function PublicLayout() {
  return <PageTransition />;
}

const nav = [
  { to: "/", label: "nav.dashboard", icon: LayoutGrid, end: true },
  { to: "/albums", label: "nav.albums", icon: Images, end: false },
  { to: "/settings", label: "nav.settings", icon: Settings, end: false },
] as const;

export function AppLayout() {
  const { data: me, isLoading } = useMe();
  useEffect(() => {
    if (me) identifyUser(me);
  }, [me]);
  if (isLoading) return <div className="min-h-dvh bg-canvas"><PageSpinner /></div>;
  if (!me) return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;

  return (
    <div className="min-h-dvh bg-white">
      <div className="flex min-h-dvh">
        <Sidebar me={me} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar me={me} />
          <main className="flex-1 bg-canvas/60 px-4 py-6 sm:px-8">
            <PageTransition />
          </main>
        </div>
      </div>
    </div>
  );
}

function Sidebar({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
    const signOut = async () => {
    await authClient.signOut();
    resetAnalytics();
    qc.clear();
    window.location.assign(LANDING_URL);
  };
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col self-start border-r border-line bg-canvas px-4 py-7 md:flex">
      <Link to="/" className="focus-ring mb-10 ml-2 self-start rounded-lg">
        <Logo />
      </Link>
      <nav className="space-y-1">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `focus-ring flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14.5px] transition-all duration-200 ${
                isActive
                  ? "bg-white font-semibold text-coral shadow-[0_1px_3px_rgba(15,31,61,0.06),0_0_0_1px_rgba(15,31,61,0.04)]"
                  : "font-medium text-ink/75 hover:translate-x-0.5 hover:bg-white/80 hover:text-ink"
              }`
            }
          >
            <Icon className="size-[19px]" strokeWidth={1.75} />
            {t(label)}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-4">
        <PlanCard me={me} />
        <div className="space-y-1">
          <a href="mailto:support@spottie.co" className="focus-ring flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-ink/80 hover:bg-white/70">
            <LifeBuoy className="size-[19px]" strokeWidth={1.75} /> {t("common.support")}
          </a>
          {!me.isAnonymous && (
            <button onClick={signOut} className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-ink/80 hover:bg-white/70">
              <LogOut className="size-[19px]" strokeWidth={1.75} /> {t("common.signOut")}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

function PlanCard({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  if (me.tier === "PRO") return null;
  const demo = me.isAnonymous;
  return (
    <div className="peek relative overflow-hidden rounded-[20px] bg-ink p-4 pb-12 text-white">
      {/* The logo's coral face, peeking up from the card's bottom edge. */}
      <span className="peek-face pointer-events-none absolute -bottom-9 left-1/2 size-[68px] -translate-x-1/2 rounded-full bg-primary" aria-hidden>
        <span className="absolute left-[27%] top-[16%] size-2.5 rounded-full bg-ink" />
        <span className="absolute right-[27%] top-[16%] size-2.5 rounded-full bg-ink" />
      </span>
      <span className="relative grid size-9 place-items-center rounded-xl bg-white/10 text-primary">
        <Crown className="size-[18px]" strokeWidth={2} />
      </span>
      <p className="relative mt-3 font-[family-name:var(--font-display)] text-[17px] font-bold leading-tight">{demo ? t("shell.keepAlbum") : t("shell.upgradeToPro")}</p>
      <p className="relative mt-1 max-w-[85%] text-[13px] text-white/70">
        {demo ? t("shell.demoLimited", { count: me.limits.photosPerAlbum }) : t("shell.proPitch", { price: fmt.eur(PLAN_PRICING.PRO.eurPerMonth), storage: fmt.n(PLAN_PRICING.PRO.storageGb) })}
      </p>
      {demo ? (
        <ButtonLink to="/sign-up" variant="primary" className="relative mt-3 h-auto min-h-9 w-full whitespace-normal py-2 text-center leading-tight">
          {t("common.createFreeAccount")}
        </ButtonLink>
      ) : (
        <UpgradeButton me={me} />
      )}
    </div>
  );
}

/** Stripe Checkout when billing is set up; otherwise the contact fallback. */
function UpgradeButton({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const { busy, upgrade } = useBilling();
  if (!me.billing.enabled)
    return (
      <a href={PRO_MAILTO} className="btn btn-md btn-primary relative mt-3 w-full">
        {t("common.upgradeNow")}
      </a>
    );
  return (
    <button type="button" onClick={upgrade} disabled={!!busy} className="btn btn-md btn-primary relative mt-3 w-full">
      {busy ? t("billing.redirecting") : t("common.upgradeNow")}
    </button>
  );
}

function TopBar({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <header className="glass sticky top-0 z-30 flex items-center gap-3 rounded-none border-b border-line/60 px-4 py-3 shadow-none sm:px-8">
      <Link to="/" className="focus-ring rounded-lg md:hidden">
        <Logo />
      </Link>
      <form
        className="hidden max-w-md flex-1 sm:block"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(`/albums${q ? `?q=${encodeURIComponent(q)}` : ""}`);
        }}
      >
        <label className="flex h-10 items-center gap-2.5 rounded-xl border border-line bg-white/80 px-3.5 transition-[border-color,box-shadow] duration-200 focus-within:border-primary/50 focus-within:shadow-[0_0_0_4px_rgb(255_111_97/0.16)]">
          <Search className="size-[18px] text-muted" strokeWidth={1.75} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("shell.searchAlbums")} className="w-full bg-transparent text-[15px] outline-none placeholder:text-subtle" />
        </label>
      </form>
      <div className="ml-auto flex items-center gap-4">
        <ButtonLink to="/albums?new=1" className="px-4">
          <Plus className="size-4" strokeWidth={2.25} /> {t("shell.newAlbum")}
        </ButtonLink>
        <LanguageSwitcher />
        <div className="flex items-center gap-3">
          <Avatar name={me.isAnonymous ? t("shell.guest") : me.name} src={me.avatarUrl} />
          <div className="hidden leading-tight lg:block">
            <p className="text-[15px] font-medium text-ink">{me.isAnonymous ? t("shell.demoAccount") : me.name}</p>
            <p className="text-[13px] text-muted">{me.tier === "PRO" ? t("shell.proPlan") : me.tier === "FREE" ? t("shell.freePlan") : t("shell.notSaved")}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
