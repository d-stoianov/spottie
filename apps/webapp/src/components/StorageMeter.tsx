import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { HardDrive } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { PLAN_LIMITS, PLAN_PRICING, type MeDto } from "@spottie/shared";
import { fmt } from "@/i18n";
import { api, ApiError } from "@/lib/api";
import { useMe } from "@/lib/queries";
import { Button, ErrorNote } from "./ui";

/** "350 MB", "1.2 GB", "100 GB". */
export function formatStorage(bytes: number) {
  const gb = bytes / 1024 ** 3;
  if (gb < 1) return `${fmt.n(Math.max(0, Math.round(bytes / 1024 ** 2)))} MB`;
  return `${fmt.n(Math.round(gb * 10) / 10)} GB`;
}

export const isStorageFull = (error: unknown) => error instanceof ApiError && error.code === "STORAGE_FULL";

/**
 * Photo storage across all albums: used of available, and the way to more. Demo → create an account,
 * Free → Pro (100 GB), Pro → add 100 GB blocks (Polar subscription; an email to us while it isn't set up).
 */
export function StorageMeter({ me, compact = false }: { me: MeDto; compact?: boolean }) {
  const { t } = useTranslation();
  const { usedBytes, limitBytes } = me.storage;
  const pct = limitBytes ? Math.min(100, Math.round((usedBytes / limitBytes) * 100)) : 0;
  return (
    <div className={compact ? "min-w-56" : ""}>
      <div className="mb-2 flex items-center justify-between gap-3 text-[13px] text-muted">
        <span className="flex items-center gap-1.5">
          <HardDrive className="size-3.5" /> {t("storage.title")}
        </span>
        <span className="tabular-nums">{t("storage.used", { used: formatStorage(usedBytes), limit: formatStorage(limitBytes) })}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-canvas" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full rounded-full ${pct >= 90 ? "bg-danger" : "bg-primary"}`} style={{ width: `${Math.max(pct, usedBytes ? 1 : 0)}%` }} />
      </div>
      <div className="mt-2">
        <MoreStorage me={me} />
      </div>
    </div>
  );
}

/** The next step to more space for this account. Also shown when an upload hits "storage full". */
export function MoreStorage({ me }: { me: MeDto }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const block = PLAN_PRICING.EXTRA_STORAGE;
  const price = fmt.eur(block.eurPerMonth);
  const change = useMutation({
    mutationFn: (blocks: number) => api<{ blocks?: number; url?: string }>(`/billing/storage`, { method: "POST", json: { blocks } }),
    onSuccess: (res) => {
      // The first block is bought through Polar Checkout; later changes apply straight away.
      if (res.url) return window.location.assign(res.url);
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ["me"] });
    },
  });

  if (me.isAnonymous)
    return (
      <Link to="/sign-up" className="text-[13px] font-medium text-primary hover:underline">
        {t("storage.createAccount", { storage: fmt.storage(PLAN_LIMITS.FREE.storageGb) })}
      </Link>
    );
  if (me.tier !== "PRO")
    return (
      <Link to="/settings?upgrade=pro" className="text-[13px] font-medium text-primary hover:underline">
        {t("storage.upgrade", { gb: fmt.n(PLAN_LIMITS.PRO.storageGb) })}
      </Link>
    );
  if (!me.billing.storageAddon)
    return (
      <a href="mailto:support@spottie.co?subject=spottie%20extra%20storage" className="text-[13px] font-medium text-primary hover:underline">
        {t("storage.askMore", { gb: fmt.n(block.storageGb), price })}
      </a>
    );

  const extra = me.storage.extraBlocks;
  // Only offer to remove a block when the photos would still fit afterwards.
  const canRemove = extra > 0 && me.storage.usedBytes <= me.storage.limitBytes - block.storageGb * 1024 ** 3;
  return (
    <div className="space-y-2">
      {extra > 0 && <p className="text-xs text-muted">{t("storage.extra", { gb: fmt.n(extra * block.storageGb), price: fmt.eur(extra * block.eurPerMonth) })}</p>}
      {confirm ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px]">{t("storage.confirm", { gb: fmt.n(block.storageGb), price })}</span>
          <Button size="sm" loading={change.isPending} onClick={() => change.mutate(extra + 1)}>
            {t("storage.confirmAdd")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>
            {t("common.cancel")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>
            {t("storage.add", { gb: fmt.n(block.storageGb), price })}
          </Button>
          {canRemove && (
            <button type="button" className="text-[13px] text-muted hover:text-ink hover:underline" disabled={change.isPending} onClick={() => change.mutate(extra - 1)}>
              {t("storage.remove", { gb: fmt.n(block.storageGb) })}
            </button>
          )}
        </div>
      )}
      <ErrorNote error={change.error} />
    </div>
  );
}

/** Under an upload or import error: what to do when storage is full. */
export function StorageFullCta({ error }: { error: unknown }) {
  const { data: me } = useMe();
  if (!me || !isStorageFull(error)) return null;
  return (
    <div className="mt-2">
      <MoreStorage me={me} />
    </div>
  );
}
