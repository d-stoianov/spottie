import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { buttonClass } from "@spottie/ui";
import { apiErrorMessage } from "@/lib/errors";

/** Shared brand primitives live in @spottie/ui (packages/ui); these need the router or the API. */
export * from "@spottie/ui";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "night" | "white";
type Size = "sm" | "md" | "lg";
const btn = (variant: Variant, size: Size, className = "") => buttonClass(variant, size, className);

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

export function SeeAll({ to, children }: { to: string; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Link to={to} className="focus-ring rounded text-sm font-semibold text-coral hover:text-primary-hover">
      {children ?? t("common.seeAll")}
    </Link>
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
