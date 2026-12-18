import { useQueryClient } from "@tanstack/react-query";
import { Crown, Images, LayoutGrid, LifeBuoy, LogOut, Plus, Search, Settings } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, NavLink, Outlet, useNavigate, useSearchParams } from "react-router";
import type { MeDto } from "@spotme/shared";
import { authClient } from "@/lib/auth";
import { useMe } from "@/lib/queries";
import { Avatar, ButtonLink, Logo, PageSpinner } from "./ui";

export function PublicLayout() {
  return <Outlet />;
}

const nav = [
  { to: "/app", label: "Dashboard", icon: LayoutGrid, end: true },
  { to: "/app/albums", label: "Albums", icon: Images, end: false },
  { to: "/app/settings", label: "Settings", icon: Settings, end: false },
];

export function AppLayout() {
  const { data: me, isLoading } = useMe();
  if (isLoading) return <div className="backdrop min-h-dvh"><PageSpinner /></div>;
  if (!me) return <Navigate to="/sign-in" replace />;

  return (
    <div className="backdrop min-h-dvh p-3 sm:p-6 lg:p-10">
      <div className="window mx-auto flex min-h-[calc(100dvh-5rem)] max-w-[1480px] overflow-hidden">
        <Sidebar me={me} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar me={me} />
          <main className="flex-1 bg-canvas/60 px-4 py-6 sm:px-8">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  );
}

function Sidebar({ me }: { me: MeDto }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const signOut = async () => {
    await authClient.signOut();
    qc.clear();
    navigate("/");
  };
  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-line bg-[#fbfaff] px-4 py-7 md:flex">
      <Link to="/app" className="focus-ring mb-10 ml-2 self-start rounded-lg">
        <Logo />
      </Link>
      <nav className="space-y-1">
        {nav.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `focus-ring flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                isActive ? "bg-white font-semibold text-primary shadow-[0_1px_3px_rgba(31,29,43,0.06)]" : "text-ink/80 hover:bg-white/70"
              }`
            }
          >
            <Icon className="size-[19px]" strokeWidth={1.75} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto space-y-4">
        <PlanCard me={me} />
        <div className="space-y-1">
          <a href="mailto:support@spotme.app" className="focus-ring flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-ink/80 hover:bg-white/70">
            <LifeBuoy className="size-[19px]" strokeWidth={1.75} /> Support
          </a>
          {!me.isAnonymous && (
            <button onClick={signOut} className="focus-ring flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-ink/80 hover:bg-white/70">
              <LogOut className="size-[19px]" strokeWidth={1.75} /> Sign out
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}

function PlanCard({ me }: { me: MeDto }) {
  if (me.tier === "PRO") return null;
  const demo = me.isAnonymous;
  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#ece8ff] via-[#f1e9ff] to-[#fde8f6] p-4">
      <span className="grid size-9 place-items-center rounded-lg bg-gradient-to-br from-[#a99bff] to-[#7d6bf5] text-white">
        <Crown className="size-[18px]" strokeWidth={1.75} />
      </span>
      <p className="mt-3 font-semibold text-ink">{demo ? "Keep your album" : "Upgrade to Pro"}</p>
      <p className="mt-0.5 text-[13px] text-muted">
        {demo ? `Demo is limited to ${me.limits.photosPerAlbum} photos` : `Unlimited albums, ${(20000).toLocaleString()} photos each`}
      </p>
      {demo ? (
        <ButtonLink to="/sign-up" variant="secondary" className="mt-3 w-full border-0 text-primary">
          Create free account
        </ButtonLink>
      ) : (
        <a
          href="mailto:hello@spotme.app?subject=spot.me%20Pro"
          className="focus-ring mt-3 flex h-10 w-full items-center justify-center rounded-xl bg-white text-sm font-semibold text-primary hover:bg-white/80"
        >
          Upgrade Now
        </a>
      )}
    </div>
  );
}

function TopBar({ me }: { me: MeDto }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <header className="flex items-center gap-3 border-b border-line bg-white px-4 py-4 sm:px-8">
      <Link to="/app" className="focus-ring rounded-lg md:hidden">
        <Logo />
      </Link>
      <form
        className="hidden max-w-md flex-1 sm:block"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(`/app/albums${q ? `?q=${encodeURIComponent(q)}` : ""}`);
        }}
      >
        <label className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-white px-3.5 focus-within:border-primary/40">
          <Search className="size-[18px] text-muted" strokeWidth={1.75} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search albums" className="w-full bg-transparent text-[15px] outline-none placeholder:text-subtle" />
        </label>
      </form>
      <div className="ml-auto flex items-center gap-4">
        <ButtonLink to="/app/albums?new=1" className="px-4">
          <Plus className="size-4" strokeWidth={2.25} /> New Album
        </ButtonLink>
        <div className="flex items-center gap-3">
          <Avatar name={me.isAnonymous ? "Guest" : me.name} />
          <div className="hidden leading-tight lg:block">
            <p className="text-[15px] font-medium text-ink">{me.isAnonymous ? "Demo account" : me.name}</p>
            <p className="text-[13px] text-muted">{me.tier === "PRO" ? "Pro plan" : me.tier === "FREE" ? "Free plan" : "Not saved yet"}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
