import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "night" | "white";

const variants: Record<Variant, string> = {
  primary: "bg-primary text-white hover:bg-primary-hover shadow-sm shadow-primary/20",
  secondary: "border border-line bg-white text-ink hover:bg-canvas",
  ghost: "text-muted hover:bg-canvas hover:text-ink",
  danger: "border border-danger/25 bg-white text-danger hover:bg-danger/5",
  night: "bg-night-2 text-night-text hover:bg-night-3",
  white: "bg-white text-night hover:bg-white/90",
};

const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm", lg: "h-11 px-5 text-[15px]" };

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof sizes; loading?: boolean }) {
  return (
    <button
      className={`focus-ring inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${sizes[size]} ${variants[variant]} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  to,
  variant = "primary",
  size = "md",
  className = "",
  children,
}: {
  to: string;
  variant?: Variant;
  size?: keyof typeof sizes;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={`focus-ring inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors ${sizes[size]} ${variants[variant]} ${className}`}>
      {children}
    </Link>
  );
}

export function Input({ label, hint, className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}</span>}
      <input
        className={`focus-ring h-11 w-full rounded-xl border border-line bg-white px-3.5 text-[15px] text-ink placeholder:text-subtle focus:border-primary/40 ${className}`}
        {...props}
      />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/**
 * Brand mark: a magnifying glass whose lens holds a person, "we find you in the crowd".
 * See docs/BRAND.md. Pure vector; also mirrored in public/favicon.svg.
 */
export function Mark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id="spotme-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8ac2" />
          <stop offset=".55" stopColor="#7d6bf5" />
          <stop offset="1" stopColor="#4fc3f7" />
        </linearGradient>
        <clipPath id="spotme-lens">
          <circle cx="17" cy="17" r="11" />
        </clipPath>
      </defs>
      <path d="M25.2 25.2 35 35" stroke="url(#spotme-ring)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="17" cy="17" r="11" fill="#fff" />
      <g clipPath="url(#spotme-lens)" fill="url(#spotme-ring)">
        <circle cx="17" cy="14.6" r="4.3" />
        <path d="M7.5 29.5c1.2-5.6 5-8.6 9.5-8.6s8.3 3 9.5 8.6z" />
      </g>
      <circle cx="17" cy="17" r="12.5" fill="none" stroke="url(#spotme-ring)" strokeWidth="3.4" />
    </svg>
  );
}

/** Lowercase wordmark "spot.me"; the dot carries the accent. */
export function Wordmark({ dark, className = "" }: { dark?: boolean; className?: string }) {
  return (
    <span className={`text-[21px] font-semibold leading-none tracking-[-0.03em] ${dark ? "text-night-text" : "text-ink"} ${className}`}>
      spot<span className="text-primary">.</span>me
    </span>
  );
}

export function Logo({ className = "", dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label="spot.me">
      <Mark />
      <Wordmark dark={dark} />
    </span>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <section className={`rounded-[var(--radius-card)] border border-line bg-white ${className}`}>{children}</section>;
}

export function CardHeader({ title, count, action }: { title: string; count?: number | string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[17px] font-semibold text-ink">
        {title}
        {count !== undefined && <span className="rounded-full bg-canvas px-2 py-0.5 text-xs font-medium text-muted">{count}</span>}
      </h2>
      {action}
    </div>
  );
}

export function SeeAll({ to, children = "See All" }: { to: string; children?: ReactNode }) {
  return (
    <Link to={to} className="focus-ring rounded text-sm font-medium text-primary hover:text-primary-hover">
      {children}
    </Link>
  );
}

export function Chip({ children, tone = "link" }: { children: ReactNode; tone?: "link" | "muted" | "white" }) {
  const t = { link: "bg-link-soft text-link", muted: "bg-canvas text-muted", white: "bg-white/85 text-ink" }[tone];
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[13px] font-medium ${t}`}>{children}</span>;
}

export function Progress({ value, tone = "bg-[#5aa9f5]" }: { value: number; tone?: string }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-white/80">
      <div className={`h-full rounded-full transition-[width] duration-500 ${tone}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function Avatar({ name, className = "size-10" }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const hues = ["from-[#ffb199] to-[#ff7eb3]", "from-[#a18cd1] to-[#fbc2eb]", "from-[#84fab0] to-[#8fd3f4]", "from-[#f6d365] to-[#fda085]"];
  const hue = hues[(name.charCodeAt(0) || 0) % hues.length];
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br text-[13px] font-semibold text-white ring-2 ring-white ${hue} ${className}`}>
      {initials || "?"}
    </span>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`size-5 animate-spin text-subtle ${className}`} />;
}

export function PageSpinner() {
  return (
    <div className="grid min-h-[40vh] place-items-center">
      <Spinner />
    </div>
  );
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-xl border border-danger/20 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

export function relativeDay(iso: string | null) {
  if (!iso) return null;
  const day = 86_400_000;
  const diff = Math.round((new Date(iso).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / day);
  if (diff === 0) return "Today";
  if (diff > 0) return `${diff} day${diff === 1 ? "" : "s"} left`;
  return `${-diff} day${diff === -1 ? "" : "s"} ago`;
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
