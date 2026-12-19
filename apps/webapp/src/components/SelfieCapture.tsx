import { useTranslation } from "react-i18next";
import { Camera, ImageUp, Lightbulb, LightbulbOff, RotateCcw, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "./ui";
import { detectFace, loadFaceDetector } from "@/lib/faceTracker";
import { PHOTO_FILE_ACCEPT } from "@spottie/shared";

type Hint = "noFace" | "closer" | "back" | "center" | "dark" | "hold" | "ready";

/** Ticks around the guide circle; they light up one by one while the face is held in place. */
const TICKS = 60;
/** How long a well-placed face must be held for the scan to complete and the photo to be taken. */
const SCAN_MS = 1400;
/** Below this average frame brightness (0–255) the selfie light is suggested. */
const DARK_LUMA = 55;

/**
 * The guide circle, in the stage's own pixels: fixed in the middle (slightly above centre, where a face
 * naturally sits), as big as fits. The CSS (`min(72cqw, 62cqh)` at 50% / 46%) draws the same circle.
 */
function guide(w: number, h: number) {
  const d = Math.min(w * 0.72, h * 0.62);
  return { cx: w / 2, cy: h * 0.46, r: d / 2 };
}

/** Average brightness of the current video frame, from a tiny downscaled copy. */
function frameLuma(v: HTMLVideoElement, ctx: CanvasRenderingContext2D | null) {
  if (!ctx || !v.videoWidth) return 255;
  ctx.drawImage(v, 0, 0, 24, 24);
  const d = ctx.getImageData(0, 0, 24, 24).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
  return sum / (d.length / 4);
}

/**
 * Front camera with a fixed guide circle. Once the face sits inside the circle at the right size, a scan runs
 * around it (the ticks fill up while the guest holds still) and the photo is taken by itself; the shutter
 * button works at any time. The selfie light turns the whole screen white around the circle, so the face is
 * lit the whole time the camera adjusts (phones have no flash on the front). Falls back to picking a photo.
 */
export function SelfieCapture({ onCapture, busy }: { onCapture: (blob: Blob) => void; busy: boolean }) {
  const { t } = useTranslation();
  const file = useRef<HTMLInputElement>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [camError, setCamError] = useState(false);
  const [light, setLight] = useState(() => localStorage.getItem("spottie:selfie-flash") === "1");
  const toggleLight = () =>
    setLight((on) => {
      localStorage.setItem("spottie:selfie-flash", on ? "0" : "1");
      return !on;
    });

  const start = async () => {
    setPreview(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 } }, audio: false });
      setStream(s);
      setCamError(false);
    } catch {
      setCamError(true);
    }
  };
  useEffect(() => () => stream?.getTracks().forEach((tr) => tr.stop()), [stream]);

  // The <video> moves between the card and the full-screen light, so attach the stream whenever it mounts.
  const videoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      video.current = el;
      if (el && stream && el.srcObject !== stream) el.srcObject = stream;
    },
    [stream],
  );

  const onCaptureRef = useRef(onCapture);
  onCaptureRef.current = onCapture;
  const capture = useCallback(() => {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext("2d")!;
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setPreview(URL.createObjectURL(blob));
        setStream(null);
        onCaptureRef.current(blob);
      },
      "image/jpeg",
      0.92,
    );
  }, []);

  // Face tracking against the fixed circle: hints until the face is inside it at a good size, then the scan
  // ring fills while it stays there and the photo is taken. Without a detector (old browser, model blocked)
  // the circle stays as a plain guide and the shutter button does the work.
  const ticks = useRef<SVGGElement>(null);
  const [tracking, setTracking] = useState(false);
  const [hint, setHint] = useState<Hint>("noFace");
  const hintRef = useRef<Hint>("noFace");
  useEffect(() => {
    if (!stream) return;
    let raf = 0;
    let stopped = false;
    let lastVideoTime = -1;
    let lastSeen = 0;
    let lastFrame = performance.now();
    let progress = 0;
    let lit = -1;
    let luma = 255;
    let lumaAt = 0;
    const lumaCtx = Object.assign(document.createElement("canvas"), { width: 24, height: 24 }).getContext("2d", { willReadFrequently: true });

    const paint = (p: number) => {
      const n = Math.round(p * TICKS);
      if (n === lit || !ticks.current) return;
      lit = n;
      ticks.current.querySelectorAll("line").forEach((line, i) => line.setAttribute("data-on", i < n ? "1" : "0"));
    };

    loadFaceDetector()
      .then((det) => {
        if (stopped) return;
        setTracking(true);
        const tick = () => {
          if (stopped) return;
          raf = requestAnimationFrame(tick);
          const v = video.current;
          if (!v || v.currentTime === lastVideoTime) return;
          lastVideoTime = v.currentTime;
          const now = performance.now();
          const dt = Math.min(100, now - lastFrame);
          lastFrame = now;
          let face = null;
          try {
            face = detectFace(det, v, now);
          } catch {
            return;
          }
          if (now - lumaAt > 500) {
            luma = frameLuma(v, lumaCtx);
            lumaAt = now;
          }
          const { cx, cy, r } = guide(v.clientWidth, v.clientHeight);
          if (face) lastSeen = now;

          let next: Hint;
          if (!face) next = now - lastSeen > 400 ? (luma < DARK_LUMA && !light ? "dark" : "noFace") : hintRef.current;
          else if (face.size < r * 0.85) next = "closer";
          else if (face.size > r * 1.9) next = "back";
          else if (Math.hypot(face.cx - cx, face.cy - cy) > r * 0.32) next = "center";
          else next = "hold";

          // The scan fills while the face is in place and drains (faster) when it leaves.
          progress = next === "hold" ? Math.min(1, progress + dt / SCAN_MS) : Math.max(0, progress - dt / (SCAN_MS / 2));
          paint(progress);
          if (progress >= 1) {
            next = "ready";
            stopped = true;
            capture();
          }
          if (next !== hintRef.current) {
            hintRef.current = next;
            setHint(next);
          }
        };
        tick();
      })
      .catch(() => setTracking(false));
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      setTracking(false);
      hintRef.current = "noFace";
      setHint("noFace");
    };
  }, [stream, light, capture]);

  const pick = (f: File | undefined) => {
    if (!f) return;
    setPreview(URL.createObjectURL(f));
    onCapture(f);
  };

  const live = !!stream && !preview;
  const scanning = hint === "hold" || hint === "ready";

  /** The camera view: video, the fixed circle with its scan ticks, and the hint. Light mode: white around the circle. */
  const stage = (
    <div className="relative size-full overflow-hidden" style={{ containerType: "size" }}>
      <video ref={videoRef} autoPlay playsInline muted className="size-full -scale-x-100 object-cover" />
      <div
        className={`pointer-events-none absolute left-1/2 top-[46%] aspect-square w-[min(72cqw,62cqh)] -translate-x-1/2 -translate-y-1/2 rounded-full ${
          light ? "shadow-[0_0_0_9999px_#fff]" : "shadow-[0_0_0_9999px_rgb(13_21_38/0.5)]"
        }`}
      >
        <svg viewBox="0 0 100 100" className="absolute -inset-[9%] size-[118%] overflow-visible" aria-hidden>
          <g ref={ticks} className={`selfie-ticks ${light ? "is-light" : ""}`}>
            {Array.from({ length: TICKS }, (_, i) => {
              const a = (i / TICKS) * 2 * Math.PI - Math.PI / 2;
              return <line key={i} data-on="0" x1={50 + 46 * Math.cos(a)} y1={50 + 46 * Math.sin(a)} x2={50 + 50 * Math.cos(a)} y2={50 + 50 * Math.sin(a)} />;
            })}
          </g>
        </svg>
        <div className={`absolute inset-0 overflow-hidden rounded-full border-2 transition-colors ${scanning ? "scan" : ""} ${scanning ? "border-primary" : light ? "border-night/25" : "border-white/70"} ${tracking ? "" : "border-dashed"}`} />
      </div>
      {tracking && (
        <p
          role="status"
          className={`pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-max max-w-[90%] rounded-full px-3.5 py-1.5 text-center text-sm font-medium backdrop-blur transition-colors ${
            scanning ? "bg-primary text-white" : light ? "bg-night text-white" : "bg-night/70 text-white"
          }`}
        >
          {t(`selfie.hint.${hint}`)}
        </p>
      )}
      <button
        type="button"
        onClick={toggleLight}
        aria-pressed={light}
        aria-label={light ? t("selfie.lightOff") : t("selfie.lightOn")}
        title={light ? t("selfie.lightOff") : t("selfie.lightOn")}
        className={`focus-ring absolute right-3 top-3 grid size-11 place-items-center rounded-full backdrop-blur transition-colors ${
          light ? "bg-night text-white" : hint === "dark" ? "animate-pulse bg-white text-night" : "bg-night/60 text-white hover:bg-night/80"
        }`}
      >
        {light ? <LightbulbOff className="size-5" /> : <Lightbulb className="size-5" />}
      </button>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className={`relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-2xl bg-night lg:aspect-[4/3] ${busy ? "scan" : ""}`}>
        {preview ? (
          <img src={preview} alt={t("selfie.alt")} className="size-full object-cover" />
        ) : live && !light ? (
          stage
        ) : live ? (
          <div className="grid size-full place-items-center p-8 text-center text-sm text-night-muted">{t("selfie.lightActive")}</div>
        ) : (
          <div className="grid size-full place-items-center p-8 text-center">
            <div>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-night-2 text-night-muted">
                <Camera className="size-6" strokeWidth={1.75} />
              </span>
              <p className="mt-4 text-sm text-night-muted">{camError ? t("selfie.cameraUnavailable") : t("selfie.lookStraight")}</p>
            </div>
          </div>
        )}
      </div>
      {/* No `capture`: phones then offer the camera or the photo library, instead of forcing the camera. */}
      <input ref={file} type="file" accept={PHOTO_FILE_ACCEPT} hidden onChange={(e) => pick(e.target.files?.[0])} />
      <div className="grid grid-cols-2 gap-2">
        {live ? (
          <Button size="lg" className="col-span-2" onClick={capture}>
            <Camera className="size-5" /> {t("selfie.take")}
          </Button>
        ) : preview ? (
          <Button size="lg" variant="secondary" className="col-span-2" onClick={start} disabled={busy}>
            <RotateCcw className="size-4" /> {t("selfie.retake")}
          </Button>
        ) : (
          <>
            <Button size="lg" onClick={start}>
              <Camera className="size-5" /> {t("selfie.useCamera")}
            </Button>
            <Button size="lg" variant="secondary" onClick={() => file.current?.click()}>
              <ImageUp className="size-5" /> {t("selfie.upload")}
            </Button>
          </>
        )}
      </div>
      <p className="flex items-center justify-center gap-1.5 text-[13px] text-muted">
        <ShieldCheck className="size-4 text-ok" /> {t("selfie.privacy")}
      </p>

      {/* Selfie light: the screen is the flash. Full screen and white everywhere but the circle, so it lights the face. */}
      {live &&
        light &&
        createPortal(
          <div className="fixed inset-0 z-[200] flex flex-col bg-white text-night" role="dialog" aria-modal aria-label={t("selfie.lightOn")}>
            <div className="relative flex-1">{stage}</div>
            <div className="grid grid-cols-[auto_1fr] gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Button size="lg" variant="secondary" onClick={toggleLight} aria-label={t("selfie.lightOff")}>
                <X className="size-5" />
              </Button>
              <Button size="lg" onClick={capture}>
                <Camera className="size-5" /> {t("selfie.take")}
              </Button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
