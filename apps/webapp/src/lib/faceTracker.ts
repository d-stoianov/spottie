import type { FaceDetector } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

/**
 * On-device face detection for the selfie camera (MediaPipe BlazeFace, short range). Frames never
 * leave the browser: the wasm runtime is served with the app, only the small model comes from Google.
 * The library is loaded on first use so it stays out of the main bundle.
 */
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

let detector: Promise<FaceDetector> | null = null;

export function loadFaceDetector(): Promise<FaceDetector> {
  detector ??= (async () => {
    const { FaceDetector } = await import("@mediapipe/tasks-vision");
    const fileset = { wasmLoaderPath, wasmBinaryPath };
    const make = (delegate: "GPU" | "CPU") =>
      FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: "VIDEO",
        minDetectionConfidence: 0.5,
      });
    return make("GPU").catch(() => make("CPU"));
  })();
  detector.catch(() => (detector = null));
  return detector;
}

/** A face in the video element's own box (px), after object-cover cropping and the mirror flip. */
export interface FaceBox {
  cx: number;
  cy: number;
  size: number;
}

/** The largest face in the current frame, mapped onto the (mirrored, object-cover) video element. */
export function detectFace(det: FaceDetector, video: HTMLVideoElement, now: number): FaceBox | null {
  const { videoWidth: vw, videoHeight: vh, clientWidth: cw, clientHeight: ch } = video;
  if (!vw || !vh || video.readyState < 2) return null;
  const faces = det.detectForVideo(video, now).detections;
  let best: { originX: number; originY: number; width: number; height: number } | undefined;
  for (const f of faces) if (f.boundingBox && (!best || f.boundingBox.width > best.width)) best = f.boundingBox;
  if (!best) return null;
  const scale = Math.max(cw / vw, ch / vh);
  const ox = (cw - vw * scale) / 2;
  const oy = (ch - vh * scale) / 2;
  const x = ox + (best.originX + best.width / 2) * scale;
  return {
    cx: cw - x, // the preview is mirrored
    cy: oy + (best.originY + best.height / 2) * scale,
    size: Math.max(best.width, best.height) * scale,
  };
}
