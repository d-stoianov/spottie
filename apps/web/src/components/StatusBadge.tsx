import type { PhotoStatus } from "@spotme/shared";

const styles: Partial<Record<PhotoStatus, [string, string]>> = {
  PENDING_UPLOAD: ["Uploading", "bg-black/60 text-white"],
  QUEUED: ["Queued", "bg-black/60 text-white"],
  PROCESSING: ["Scanning", "bg-primary text-white"],
  NO_FACES: ["No faces", "bg-black/60 text-white/80"],
  DUPLICATE: ["Duplicate", "bg-warn text-white"],
  FAILED: ["Failed", "bg-danger text-white"],
};

/** Small overlay chip on a photo tile; READY photos show nothing (the caption has the face count). */
export function StatusBadge({ status }: { status: PhotoStatus }) {
  const s = styles[status];
  if (!s) return null;
  return <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium backdrop-blur ${s[1]}`}>{s[0]}</span>;
}

export function statusLabel(status: PhotoStatus, faces: number) {
  if (status === "READY") return `${faces} face${faces === 1 ? "" : "s"}`;
  return styles[status]?.[0] ?? status;
}
