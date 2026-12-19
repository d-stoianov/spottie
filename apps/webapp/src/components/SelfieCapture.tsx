import { useTranslation } from "react-i18next";
import { Camera, ImageUp, RotateCcw, ShieldCheck, Zap, ZapOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "./ui";
import { detectFace, loadFaceDetector } from "@/lib/faceTracker";
import { PHOTO_FILE_ACCEPT } from "@spottie/shared";

type Hint = "noFace" | "closer" | "back" | "center" | "ready";

/**
 * After the screen turns white, wait until the camera has adjusted to the light: sample the frame's
 * brightness every 100 ms and go once it stops rising. Laptop webcams adapt much more slowly than
 * phones (a fixed short delay captured them still dark), so allow up to 2 s, at least 400 ms.
 */
async function waitForExposure(v: HTMLVideoElement) {
  const c = document.createElement("canvas");
  c.width = c.height = 24;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const luma = () => {
    if (!ctx) return 0;
    ctx.drawImage(v, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i]! + 0.7152 * d[i + 1]! + 0.0722 * d[i + 2]!;
    return sum / (d.length / 4);
  };
  const start = performance.now();
  let prev = luma();
  let steady = 0;
  while (performance.now() - start < 2000) {
    await new Promise((r) => setTimeout(r, 100));
    const now = luma();
    steady = Math.abs(now - prev) < 1.5 ? steady + 1 : 0;
    prev = now;
    if (performance.now() - start >= 400 && steady >= 2) break;
  }
}

/** Front camera with a face guide; falls back to picking a photo. */
export function SelfieCapture({ onCapture, busy }: { onCapture: (blob: Blob) => void; busy: boolean }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [camError, setCamError] = useState(false);
  // Screen flash: the front camera has no flash, so the whole screen turns white to light the face.
  const [flash, setFlash] = useState(() => localStorage.getItem("spottie:selfie-flash") === "1");
  const [flashing, setFlashing] = useState(false);
  const toggleFlash = () =>
    setFlash((on) => {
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

  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, [stream]);

  // Face tracking: a ring follows the face (smoothed), with a hint until it is close enough and centred.
  // Without a detector (old browser, model blocked) the static oval guide stays.
  const ring = useRef<HTMLDivElement>(null);
  const [tracking, setTracking] = useState(false);
  const [hint, setHint] = useState<Hint>("noFace");
  useEffect(() => {
    if (!stream) return;
    let raf = 0;
    let stopped = false;
    let lastSeen = 0;
    let lastVideoTime = -1;
    const pos = { cx: 0, cy: 0, size: 0, init: false };
    loadFaceDetector()
      .then((det) => {
        if (stopped) return;
        setTracking(true);
        const tick = () => {
          if (stopped) return;
          raf = requestAnimationFrame(tick);
          const v = video.current;
          const el = ring.current;
          if (!v || !el || v.currentTime === lastVideoTime) return;
          lastVideoTime = v.currentTime;
          const now = performance.now();
          let face = null;
          try {
            face = detectFace(det, v, now);
          } catch {
            return;
          }
          const w = v.clientWidth;
          const h = v.clientHeight;
          // No face: drift back to the default guide in the middle.
          const target = face ? { cx: face.cx, cy: face.cy, size: face.size * 1.55 } : { cx: w / 2, cy: h * 0.46, size: w * 0.62 };
          if (face) lastSeen = now;
          const k = pos.init ? (face ? 0.35 : 0.12) : 1;
          pos.cx += (target.cx - pos.cx) * k;
          pos.cy += (target.cy - pos.cy) * k;
          pos.size += (target.size - pos.size) * k;
          pos.init = true;
          el.style.width = el.style.height = `${pos.size}px`;
          el.style.transform = `translate(${pos.cx - pos.size / 2}px, ${pos.cy - pos.size / 2}px)`;

          let next: Hint = "ready";
          if (!face) next = now - lastSeen > 400 ? "noFace" : hintRef.current;
          else if (face.size < w * 0.3) next = "closer";
          else if (face.size > w * 0.72) next = "back";
          else if (Math.hypot(face.cx - w / 2, face.cy - h * 0.46) > w * 0.17) next = "center";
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
  }, [stream]);
  const hintRef = useRef<Hint>("noFace");
  const ready = tracking && hint === "ready";

  const snap = async () => {
    const v = video.current;
    if (!v || flashing) return;
    if (flash) {
      // Light the face, give the camera's auto-exposure a moment to settle, then capture under the light.
      setFlashing(true);
      await waitForExposure(v);
    }
    try {
      capture(v);
    } finally {
      if (flash) setTimeout(() => setFlashing(false), 120);
    }
  };

  const capture = (v: HTMLVideoElement) => {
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
        stream?.getTracks().forEach((t) => t.stop());
        setStream(null);
        onCapture(blob);
      },
      "image/jpeg",
      0.92,
    );
  };

  const pick = (f: File | undefined) => {
    if (!f) return;
    setPreview(URL.createObjectURL(f));
    onCapture(f);
  };

  return (
    <div className="space-y-4">
      <div className={`relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-2xl bg-night lg:aspect-[4/3] ${busy ? "scan" : ""}`}>
        {preview ? (
          <img src={preview} alt={t("selfie.alt")} className="size-full object-cover" />
        ) : stream ? (
          <video ref={video} autoPlay playsInline muted className="size-full -scale-x-100 object-cover" />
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
        {stream && !preview && !tracking && <div className="pointer-events-none absolute inset-[16%_18%_20%] rounded-[50%] border-2 border-dashed border-white/70" />}
        {stream && !preview && (
          <>
            {/* The ring follows the face; everything outside it dims, like a spotlight. */}
            <div
              ref={ring}
              className={`pointer-events-none absolute left-0 top-0 rounded-full transition-[border-color,box-shadow,opacity] duration-300 ${tracking ? "opacity-100" : "opacity-0"} ${
                ready
                  ? "border-[3px] border-primary shadow-[0_0_0_9999px_rgb(13_21_38/0.45),0_0_28px_4px_rgb(255_107_91/0.55)]"
                  : hint === "noFace"
                    ? "border-2 border-dashed border-white/70 shadow-[0_0_0_9999px_rgb(13_21_38/0.3)]"
                    : "border-2 border-white shadow-[0_0_0_9999px_rgb(13_21_38/0.45)]"
              }`}
            />
            {tracking && (
              <p
                role="status"
                className={`pointer-events-none absolute inset-x-0 bottom-4 mx-auto w-max max-w-[90%] rounded-full px-3.5 py-1.5 text-center text-sm font-medium backdrop-blur transition-colors ${ready ? "bg-primary text-white" : "bg-night/70 text-white"}`}
              >
                {t(`selfie.hint.${hint}`)}
              </p>
            )}
          </>
        )}
        {stream && !preview && (
          <button
            type="button"
            onClick={toggleFlash}
            aria-pressed={flash}
            aria-label={flash ? t("selfie.flashOn") : t("selfie.flashOff")}
            title={flash ? t("selfie.flashOn") : t("selfie.flashOff")}
            className={`focus-ring absolute right-3 top-3 grid size-11 place-items-center rounded-full backdrop-blur transition-colors ${flash ? "bg-white text-night" : "bg-night/60 text-white hover:bg-night/80"}`}
          >
            {flash ? <Zap className="size-5" fill="currentColor" /> : <ZapOff className="size-5" />}
          </button>
        )}
      </div>
      <input ref={file} type="file" accept={PHOTO_FILE_ACCEPT} capture="user" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <div className="grid grid-cols-2 gap-2">
        {stream ? (
          <Button size="lg" className="col-span-2" onClick={snap} disabled={flashing}>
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
      {flashing && createPortal(<div className="fixed inset-0 z-[200] bg-white" aria-hidden />, document.body)}
      <p className="flex items-center justify-center gap-1.5 text-[13px] text-muted">
        <ShieldCheck className="size-4 text-ok" /> {t("selfie.privacy")}
      </p>
    </div>
  );
}
