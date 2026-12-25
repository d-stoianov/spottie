"""Image decoding and InsightFace inference."""

import io
import logging
import threading
from dataclasses import dataclass
from datetime import datetime

import numpy as np
from insightface.utils import face_align
from PIL import ExifTags, Image, ImageOps
from pillow_heif import register_heif_opener

from .memory import session_options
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
            sess_options=session_options(),
        )
        self._app.prepare(ctx_id=-1, det_size=(settings.det_sizes[0], settings.det_sizes[0]))
        self._det = self._app.det_model
        self._rec = self._app.models["recognition"]
        self._det_sizes = [(s, s) for s in settings.det_sizes]
        # onnxruntime sessions are thread-safe, but InsightFace's wrapper keeps
        # per-call state; serialize inference and parallelize I/O around it.
        self._lock = threading.Lock()
        log.info("Loaded InsightFace model %s (detector sizes %s)", settings.model_name, settings.det_sizes)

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
            bboxes, kpss = self._det.detect(bgr, input_size=self._det_sizes, det_thresh=settings.min_det_score)
            keep = [
                i
                for i, b in enumerate(bboxes)
                if kpss is not None and min(b[2] - b[0], b[3] - b[1]) / scale >= settings.min_face_px
            ]
            if not keep:
                return []
            crops = [face_align.norm_crop(bgr, landmark=kpss[i], image_size=self._rec.input_size[0]) for i in keep]
            # Flip test: embed each aligned face and its mirror image, and average. One batch, a steadier signature.
            feats = self._rec.get_feat(crops + [np.ascontiguousarray(c[:, ::-1]) for c in crops])

        n = len(keep)
        out: list[DetectedFace] = []
        for j, i in enumerate(keep):
            emb = feats[j] + feats[n + j]
            x1, y1, x2, y2 = (float(v) / scale for v in bboxes[i][:4])
            out.append(
                DetectedFace(
                    bbox=[round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)],
                    det_score=float(bboxes[i][4]),
                    embedding=(emb / np.linalg.norm(emb)).astype(np.float32),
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
