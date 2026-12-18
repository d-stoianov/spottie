import type { PhotoStatus } from "@spottie/shared";
import i18n from "@/i18n";

const styles: Partial<Record<PhotoStatus, string>> = {
  PENDING_UPLOAD: "bg-black/60 text-white",
  QUEUED: "bg-black/60 text-white",
  PROCESSING: "bg-primary text-white",
  NO_FACES: "bg-black/60 text-white/80",
  DUPLICATE: "bg-warn text-white",
  NSFW: "bg-danger text-white",
  FAILED: "bg-danger text-white",
};

/** Small overlay chip on a photo tile; READY photos show nothing (the caption has the face count). */
export function StatusBadge({ status }: { status: PhotoStatus }) {
  const cls = styles[status];
  if (!cls) return null;
  return <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium backdrop-blur ${cls}`}>{i18n.t(`status.${status}`)}</span>;
}

export function statusLabel(status: PhotoStatus, faces: number) {
  if (status === "READY") return i18n.t("status.faces", { count: faces });
  return i18n.t(`status.${status}`);
}
