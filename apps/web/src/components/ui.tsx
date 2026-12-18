import { Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router";
import { fmt } from "@/i18n";
import { apiErrorMessage } from "@/lib/errors";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "night" | "white";
type Size = "sm" | "md" | "lg";

/** Button styles live in index.css (.btn-*): layered, slim, and they react to hover/press. */
const btn = (variant: Variant, size: Size, className = "") => `btn btn-${size} btn-${variant} ${className}`;

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button className={btn(variant, size, className)} disabled={loading || props.disabled} {...props}>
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
  size?: Size;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={btn(variant, size, className)}>
      {children}
    </Link>
  );
}

/** For plain <a> elements (downloads, external links) that should look like buttons. */
export const buttonClass = btn;

export function Input({ label, hint, className = "", ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string; hint?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-[13px] font-medium text-ink">{label}</span>}
      <input
        className={`h-10 w-full rounded-xl border border-line bg-white px-3.5 text-[14.5px] text-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-subtle hover:border-ink/15 focus:border-primary/50 focus:shadow-[0_0_0_4px_rgb(255_111_97/0.16)] ${className}`}
        {...props}
      />
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/**
 * Brand mark "the peek": a navy photo tile on a coral photo stack, with a coral face
 * peeking up from the bottom edge. "You're somewhere in the pile, and we spotted you."
 * See docs/BRAND.md. Pure vector; mirrored in public/favicon.svg.
 */
export const BRAND = { navy: "#0f1f3d", navyOnDark: "#313e58", coral: "#ff6f61", blush: "#ffc7c0" } as const;

export function Mark({ className = "size-8", dark }: { className?: string; dark?: boolean }) {
  const clip = useId();
  const tile = dark ? BRAND.navyOnDark : BRAND.navy;
  return (
    <svg viewBox="1 -2 41 41" className={`peek shrink-0 overflow-visible ${className}`} aria-hidden>
      <rect x="8" y="1" width="30" height="30" rx="9" fill={BRAND.blush} transform="rotate(14 23 16)" />
      <rect x="6" y="2.5" width="31" height="31" rx="9" fill={BRAND.coral} transform="rotate(7 21.5 18)" />
      <rect x="2" y="6" width="32" height="32" rx="9" fill={tile} />
      <clipPath id={clip}>
        <rect x="2" y="6" width="32" height="32" rx="9" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <g className="peek-face">
          <circle cx="18" cy="38" r="13.4" fill={BRAND.coral} />
          <circle cx="13.5" cy="31.9" r="2.4" fill={tile} />
          <circle cx="22.5" cy="31.9" r="2.4" fill={tile} />
          <circle cx="14.34" cy="31.06" r=".82" fill="#fff" />
          <circle cx="23.34" cy="31.06" r=".82" fill="#fff" />
        </g>
      </g>
    </svg>
  );
}

/** Lowercase wordmark "spottie" in heavy Baloo 2. */
export function Wordmark({ dark, className = "" }: { dark?: boolean; className?: string }) {
  return (
    <span className={`font-[family-name:var(--font-display)] text-[26px] font-extrabold leading-none tracking-[-0.02em] ${dark ? "text-night-text" : "text-ink"} ${className}`}>
      spottie
    </span>
  );
}

export function Logo({ className = "", dark }: { className?: string; dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} aria-label="spottie">
      <Mark dark={dark} />
      <Wordmark dark={dark} className="-mb-0.5" />
    </span>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <section className={`rounded-[var(--radius-card)] border border-line bg-white transition-shadow duration-300 hover:shadow-[0_10px_30px_-20px_rgb(15_31_61/0.3)] ${className}`}>{children}</section>;
}

export function CardHeader({ title, count, action }: { title: string; count?: number | string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="flex items-center gap-2 text-[19px] leading-tight text-ink">
        {title}
        {count !== undefined && <span className="rounded-full bg-primary-soft px-2 py-0.5 font-sans text-xs font-semibold tracking-normal text-coral">{count}</span>}
      </h2>
      {action}
    </div>
  );
}

export function SeeAll({ to, children }: { to: string; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="focus-ring rounded text-sm font-semibold text-coral hover:text-primary-hover">
      {children ?? t("common.seeAll")}
    </Link>
  );
}

export function Chip({ children, tone = "link" }: { children: ReactNode; tone?: "link" | "muted" | "white" }) {
  const t = { link: "bg-primary-soft text-coral", muted: "bg-canvas text-muted", white: "bg-white/85 text-ink" }[tone];
  return <span className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[13px] font-semibold ${t}`}>{children}</span>;
}

export function Progress({ value, tone = "bg-primary" }: { value: number; tone?: string }) {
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
  const hues = ["from-[#ffb3a8] to-[#ff6f61]", "from-[#5d6f99] to-[#0f1f3d]", "from-[#ffd29d] to-[#f7a26b]", "from-[#9fd8cb] to-[#2bb3a3]"];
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
    <p role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">
      {apiErrorMessage(error)}
    </p>
  );
}

// Locale-aware, following the selected UI language (see src/i18n).
export const relativeDay = fmt.relativeDay;
export const shortDate = fmt.date;
