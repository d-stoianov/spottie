import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Crown, Images, LayoutGrid, LifeBuoy, LogOut, Plus, Settings } from "lucide-react";
import { useEffect } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation } from "react-router";
import { DEMO_SAMPLE_PHOTOS, PLAN_PRICING, type MeDto } from "@spottie/shared";
import { authClient } from "@/lib/auth";
import { LANDING_URL } from "@/lib/urls";
import { fmt } from "@/i18n";
import { identifyUser, LanguageSwitcher, resetAnalytics } from "@spottie/ui";
import { useMe } from "@/lib/queries";
import { PRO_MAILTO, useBilling } from "@/lib/billing";
import { Avatar, ButtonLink, Logo, Mark, PageSpinner } from "./ui";
import { QuickImport } from "./QuickImport";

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
          {/* Phones: room at the bottom for the tab bar. */}
          <main className="flex-1 bg-canvas/60 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-8 md:pb-6">
            <PageTransition />
          </main>
        </div>
      </div>
      <TabBar />
    </div>
  );
}

/** Phones and small tablets have no sidebar: the same pages as a tab bar along the bottom. */
function TabBar() {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("shell.navigation")}
      className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      {nav.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `focus-ring flex flex-col items-center gap-0.5 py-2.5 text-[11.5px] font-medium ${isActive ? "text-coral" : "text-ink/60 hover:text-ink"}`
          }
        >
          <Icon className="size-[21px]" strokeWidth={1.75} />
          {t(label)}
        </NavLink>
      ))}
    </nav>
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
        {demo ? t("shell.demoLimited", { count: me.limits.photosPerAlbum - DEMO_SAMPLE_PHOTOS }) : t("shell.proPitch", { price: fmt.eur(PLAN_PRICING.PRO.eurPerMonth), storage: fmt.n(PLAN_PRICING.PRO.storageGb) })}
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

/** Polar Checkout when billing is set up; otherwise the contact fallback. */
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
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-canvas px-4 py-3 sm:gap-3 sm:px-8">
      {/* Phones: the mark alone and icon buttons, so the bar fits in 320 px. */}
      <Link to="/" className="focus-ring shrink-0 rounded-lg md:hidden" aria-label="spottie">
        <Mark className="size-8 sm:hidden" />
        <Logo className="max-sm:hidden" />
      </Link>
      <div className="ml-auto flex items-center gap-2 sm:gap-4">
        <QuickImport me={me} />
        <ButtonLink to="/albums?new=1" className="px-3 sm:px-4">
          <Plus className="size-4" strokeWidth={2.25} /> <span className="max-sm:sr-only">{t("shell.newAlbum")}</span>
        </ButtonLink>
        <LanguageSwitcher />
        <Link to="/settings" className="focus-ring flex shrink-0 items-center gap-3 rounded-full" aria-label={t("nav.settings")}>
          <Avatar name={me.isAnonymous ? t("shell.guest") : me.name} src={me.avatarUrl} />
          <div className="hidden leading-tight lg:block">
            <p className="text-[15px] font-medium text-ink">{me.isAnonymous ? t("shell.demoAccount") : me.name}</p>
            <p className="text-[13px] text-muted">{me.tier === "PRO" ? t("shell.proPlan") : me.tier === "FREE" ? t("shell.freePlan") : t("shell.notSaved")}</p>
          </div>
        </Link>
      </div>
    </header>
  );
}
