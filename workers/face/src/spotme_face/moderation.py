"""Content filter: flags photos with explicit nudity (NudeNet, ONNX, ~12 MB model)."""

import logging
import threading
from dataclasses import dataclass

import numpy as np
from PIL import Image

from .settings import settings

log = logging.getLogger(__name__)


@dataclass
class Verdict:
    flagged: bool
    labels: list[tuple[str, float]]  # matching labels and scores, highest first

    def reason(self) -> str:
        found = ", ".join(f"{label.lower().replace('_', ' ')} {score:.2f}" for label, score in self.labels[:3])
        return f"Hidden by content filter: {found}"


class ContentFilter:
    def __init__(self) -> None:
        from nudenet import NudeDetector

        self._detector = NudeDetector(providers=["CPUExecutionProvider"])
        self._labels = {x.strip() for x in settings.nsfw_labels.split(",") if x.strip()}
        self._lock = threading.Lock()
        log.info("Content filter on (threshold %.2f, %d labels)", settings.nsfw_threshold, len(self._labels))

    def check(self, img: Image.Image) -> Verdict:
        small = img.copy()
        small.thumbnail((1280, 1280))
        bgr = np.asarray(small)[:, :, ::-1].copy()
        with self._lock:
            detections = self._detector.detect(bgr)
        hits = sorted(
            ((d["class"], float(d["score"])) for d in detections
             if d["class"] in self._labels and d["score"] >= settings.nsfw_threshold),
            key=lambda x: -x[1],
        )
        return Verdict(flagged=bool(hits), labels=hits)
