import { Camera, ImageUp, RotateCcw, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";

/** Front camera with a face guide; falls back to picking a photo. */
export function SelfieCapture({ onCapture, busy }: { onCapture: (blob: Blob) => void; busy: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [camError, setCamError] = useState(false);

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

  const snap = () => {
    const v = video.current;
    if (!v) return;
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
      <div className={`relative mx-auto aspect-[4/5] w-full overflow-hidden rounded-2xl bg-night ${busy ? "scan" : ""}`}>
        {preview ? (
          <img src={preview} alt="Your selfie" className="size-full object-cover" />
        ) : stream ? (
          <video ref={video} autoPlay playsInline muted className="size-full -scale-x-100 object-cover" />
        ) : (
          <div className="grid size-full place-items-center p-8 text-center">
            <div>
              <span className="mx-auto grid size-14 place-items-center rounded-full bg-night-2 text-night-muted">
                <Camera className="size-6" strokeWidth={1.75} />
              </span>
              <p className="mt-4 text-sm text-night-muted">{camError ? "Camera unavailable. Upload a selfie instead." : "Look straight at the camera in good light."}</p>
            </div>
          </div>
        )}
        {stream && !preview && <div className="pointer-events-none absolute inset-[16%_18%_20%] rounded-[50%] border-2 border-dashed border-white/70" />}
      </div>
      <input ref={file} type="file" accept="image/*" capture="user" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <div className="grid grid-cols-2 gap-2">
        {stream ? (
          <Button size="lg" className="col-span-2" onClick={snap}>
            <Camera className="size-5" /> Take selfie
          </Button>
        ) : preview ? (
          <Button size="lg" variant="secondary" className="col-span-2" onClick={start} disabled={busy}>
            <RotateCcw className="size-4" /> Retake
          </Button>
        ) : (
          <>
            <Button size="lg" onClick={start}>
              <Camera className="size-5" /> Use camera
            </Button>
            <Button size="lg" variant="secondary" onClick={() => file.current?.click()}>
              <ImageUp className="size-5" /> Upload
            </Button>
          </>
        )}
      </div>
      <p className="flex items-center justify-center gap-1.5 text-[13px] text-muted">
        <ShieldCheck className="size-4 text-ok" /> Your selfie is used once to find you, then discarded.
      </p>
    </div>
  );
}
