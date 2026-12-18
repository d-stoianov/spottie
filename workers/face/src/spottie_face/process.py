"""face.process: detect faces in one uploaded photo and store their embeddings."""

import hashlib
import logging
from typing import Any

from psycopg.types.json import Jsonb

from . import storage
from .db import pool
from .engine import FaceEngine, UnreadableImage, decode, thumbnail
from .moderation import ContentFilter

log = logging.getLogger(__name__)
QUEUE = "face.process"


def _set_status(photo_id: str, status: str, error: str | None = None) -> None:
    with pool.connection() as conn:
        conn.execute(
            "UPDATE photos SET status = %s, error = %s, updated_at = now() WHERE id = %s",
            (status, error, photo_id),
        )


def process_photo(engine: FaceEngine, payload: dict[str, Any], content_filter: ContentFilter | None = None) -> None:
    photo_id = payload["photoId"]
    with pool.connection() as conn:
        photo = conn.execute(
            "SELECT id::text, album_id, storage_key, status FROM photos WHERE id = %s", (photo_id,)
        ).fetchone()
    if photo is None:
        log.info("Photo %s no longer exists, skipping", photo_id)
        return

    _set_status(photo_id, "PROCESSING")
    data = storage.get_bytes(photo["storage_key"])
    sha = hashlib.sha256(data).hexdigest()

    with pool.connection() as conn:
        dup = conn.execute(
            """SELECT 1 FROM photos WHERE album_id = %s AND sha256 = %s AND id <> %s
               AND status NOT IN ('DUPLICATE', 'FAILED', 'PENDING_UPLOAD') LIMIT 1""",
            (photo["album_id"], sha, photo_id),
        ).fetchone()
    if dup:
        with pool.connection() as conn:
            conn.execute(
                "UPDATE photos SET status = 'DUPLICATE', sha256 = %s, error = NULL, updated_at = now() WHERE id = %s",
                (sha, photo_id),
            )
        return

    try:
        decoded = decode(data)
    except UnreadableImage as exc:
        # Retrying won't help a corrupt or unsupported file.
        _set_status(photo_id, "FAILED", f"Unreadable image: {exc}"[:500])
        return

    img = decoded.image
    thumb_key = f"albums/{photo['album_id']}/thumbs/{photo_id}.webp"

    if content_filter is not None:
        verdict = content_filter.check(img)
        if verdict.flagged:
            # Never index faces of a hidden photo, so it can't reach guests.
            storage.put_bytes(thumb_key, thumbnail(img, blur=True), "image/webp")
            with pool.connection() as conn, conn.transaction():
                conn.execute("DELETE FROM faces WHERE photo_id = %s", (photo_id,))
                conn.execute(
                    """UPDATE photos SET status = 'NSFW', face_count = 0, width = %s, height = %s, sha256 = %s,
                       thumb_key = %s, taken_at = %s, error = %s, updated_at = now() WHERE id = %s""",
                    (img.width, img.height, sha, thumb_key, decoded.taken_at, verdict.reason()[:500], photo_id),
                )
            log.warning("Photo %s hidden by content filter: %s", photo_id, verdict.labels)
            return

    faces = engine.detect(img)
    storage.put_bytes(thumb_key, thumbnail(img), "image/webp")

    with pool.connection() as conn, conn.transaction():
        conn.execute("DELETE FROM faces WHERE photo_id = %s", (photo_id,))
        for f in faces:
            conn.execute(
                "INSERT INTO faces (photo_id, album_id, bbox, det_score, embedding) VALUES (%s, %s, %s, %s, %s)",
                (photo_id, photo["album_id"], Jsonb(f.bbox), f.det_score, f.embedding),
            )
        conn.execute(
            """UPDATE photos SET status = %s, face_count = %s, width = %s, height = %s, sha256 = %s,
               thumb_key = %s, taken_at = %s, error = NULL, updated_at = now() WHERE id = %s""",
            ("READY" if faces else "NO_FACES", len(faces), img.width, img.height, sha, thumb_key, decoded.taken_at, photo_id),
        )
    log.info("Photo %s: %d face(s)", photo_id, len(faces))


def on_final_failure(payload: dict[str, Any], error: str) -> None:
    _set_status(payload["photoId"], "FAILED", error[:500])
