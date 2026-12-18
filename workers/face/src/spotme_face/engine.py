"""Image decoding and InsightFace inference."""

import io
import logging
import threading
from dataclasses import dataclass
from datetime import datetime

import numpy as np
from PIL import ExifTags, Image, ImageOps
from pillow_heif import register_heif_opener

from .settings import settings

register_heif_opener()
Image.MAX_IMAGE_PIXELS = 200_000_000
log = logging.getLogger(__name__)


class UnreadableImage(Exception):
    pass


@dataclass
class DecodedImage:
    image: Image.Image  # RGB, EXIF-rotated, full resolution
    taken_at: datetime | None


@dataclass
class DetectedFace:
    bbox: list[float]  # x1, y1, x2, y2 in original-image pixels
    det_score: float
    embedding: np.ndarray  # L2-normalized, 512-d


def decode(data: bytes) -> DecodedImage:
    try:
        img = Image.open(io.BytesIO(data))
        exif = img.getexif()
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception as exc:  # noqa: BLE001 - any decoder error means "can't read"
        raise UnreadableImage(str(exc)) from exc
    return DecodedImage(image=img, taken_at=_taken_at(exif))


def _taken_at(exif: Image.Exif) -> datetime | None:
    try:
        sub = exif.get_ifd(ExifTags.IFD.Exif)
        raw = sub.get(ExifTags.Base.DateTimeOriginal) or exif.get(ExifTags.Base.DateTime)
        return datetime.strptime(str(raw), "%Y:%m:%d %H:%M:%S") if raw else None
    except Exception:  # noqa: BLE001
        return None


class FaceEngine:
    def __init__(self) -> None:
        from insightface.app import FaceAnalysis

        self._app = FaceAnalysis(
            name=settings.model_name,
            root=settings.model_root,
            allowed_modules=["detection", "recognition"],
            providers=["CPUExecutionProvider"],
        )
        self._app.prepare(ctx_id=-1, det_size=(settings.det_size, settings.det_size))
        # onnxruntime sessions are thread-safe, but InsightFace's wrapper keeps
        # per-call state; serialize inference and parallelize I/O around it.
        self._lock = threading.Lock()
        log.info("Loaded InsightFace model %s", settings.model_name)

    def detect(self, img: Image.Image, pad_retry: bool = False) -> list[DetectedFace]:
        faces = self._detect(img)
        if faces or not pad_retry:
            return faces
        # Close-up selfies where the face fills the frame trip up the detector;
        # retry on a canvas with a neutral border around the image.
        pad = max(img.size) // 2
        canvas = Image.new("RGB", (img.width + 2 * pad, img.height + 2 * pad), (127, 127, 127))
        canvas.paste(img, (pad, pad))
        return [
            DetectedFace(bbox=[f.bbox[0] - pad, f.bbox[1] - pad, f.bbox[2] - pad, f.bbox[3] - pad], det_score=f.det_score, embedding=f.embedding)
            for f in self._detect(canvas)
        ]

    def _detect(self, img: Image.Image) -> list[DetectedFace]:
        scale = 1.0
        longest = max(img.size)
        if longest > settings.max_side:
            scale = settings.max_side / longest
            img = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.LANCZOS)
        bgr = np.asarray(img)[:, :, ::-1].copy()
        with self._lock:
            faces = self._app.get(bgr)

        out: list[DetectedFace] = []
        for f in faces:
            x1, y1, x2, y2 = (float(v) / scale for v in f.bbox)
            if f.det_score < settings.min_det_score or min(x2 - x1, y2 - y1) < settings.min_face_px:
                continue
            out.append(
                DetectedFace(
                    bbox=[round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                    det_score=float(f.det_score),
                    embedding=np.asarray(f.normed_embedding, dtype=np.float32),
                )
            )
        return out


def thumbnail(img: Image.Image, blur: bool = False) -> bytes:
    thumb = img.copy()
    thumb.thumbnail((settings.thumb_side, settings.thumb_side), Image.Resampling.LANCZOS)
    if blur:
        from PIL import ImageFilter

        thumb = thumb.filter(ImageFilter.GaussianBlur(radius=max(thumb.size) / 18))
    buf = io.BytesIO()
    thumb.save(buf, "WEBP", quality=80, method=4)
    return buf.getvalue()
