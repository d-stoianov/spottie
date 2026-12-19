import { useTranslation } from "react-i18next";
import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Trash2 } from "lucide-react";
import { Button, ErrorNote } from "./ui";
import { useScrollLock } from "@/lib/useScrollLock";

/**
 * A blocking "are you sure?" dialog for destructive actions. Esc or the backdrop cancels;
 * focus starts on Cancel so Enter never deletes by accident.
 */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  loading = false,
  error,
  danger = true,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: ReactNode;
  confirmLabel: string;
  loading?: boolean;
  error?: unknown;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  useScrollLock();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !loading && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [loading, onCancel]);

  return createPortal(
    <div
      className="overlay-in fixed inset-0 z-[95] grid place-items-center bg-night/70 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && !loading && onCancel()}
    >
      <div role="alertdialog" aria-modal aria-labelledby="confirm-title" className="window modal-in w-full max-w-md p-6 text-ink">
        {danger && (
          <span className="mb-4 grid size-11 place-items-center rounded-2xl bg-danger/10 text-danger">
            <Trash2 className="size-5" />
          </span>
        )}
        <h2 id="confirm-title" className="text-[22px] leading-tight">
          {title}
        </h2>
        <div className="mt-2 text-[15px] leading-relaxed text-muted">{body}</div>
        {error ? (
          <div className="mt-4">
            <ErrorNote error={error} />
          </div>
        ) : null}
        <div className="mt-6 flex justify-end gap-2.5">
          <Button autoFocus variant="secondary" onClick={onCancel} disabled={loading}>
            {t("common.cancel")}
          </Button>
          <Button
            variant={danger ? "danger" : "primary"}
            // Solid red for the destructive action (btn-danger alone is an outline).
            style={danger ? { background: "var(--color-danger)", color: "#fff", boxShadow: "none" } : undefined}
            onClick={onConfirm}
            loading={loading}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
