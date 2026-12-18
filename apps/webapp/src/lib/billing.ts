import { useState } from "react";
import { api } from "./api";

/** Contact fallback while Stripe isn't configured on the API (me.billing.enabled is false). */
export const PRO_MAILTO = "mailto:support@spottie.co?subject=spottie%20Pro";

/** Start Stripe Checkout for Pro, or open the billing portal. Both redirect to Stripe. */
export function useBilling() {
  const [busy, setBusy] = useState<"checkout" | "portal" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const go = async (kind: "checkout" | "portal") => {
    setBusy(kind);
    setError(null);
    try {
      const { url } = await api<{ url: string }>(`/billing/${kind}`, { method: "POST" });
      window.location.assign(url);
    } catch (e) {
      setError(e);
      setBusy(null);
    }
  };
  return { busy, error, upgrade: () => go("checkout"), manage: () => go("portal") };
}
