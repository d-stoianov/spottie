"""Postgres job queue client. Mirrors apps/api/src/lib/jobs.ts: keep the SQL in sync."""

import json
import logging
import threading
import time
from collections.abc import Callable
from typing import Any

from .db import pool

log = logging.getLogger(__name__)

CLAIM_SQL = """
UPDATE jobs SET status = 'RUNNING', locked_at = now(), attempts = attempts + 1, updated_at = now()
WHERE id = (
  SELECT id FROM jobs
  WHERE queue = %(queue)s
    AND ((status = 'QUEUED' AND run_at <= now())
      OR (status = 'RUNNING' AND locked_at < now() - interval '30 minutes'))
  ORDER BY run_at, id
  FOR UPDATE SKIP LOCKED
  LIMIT 1
)
RETURNING id, payload, attempts, max_attempts
"""


def claim(queue: str) -> dict[str, Any] | None:
    with pool.connection() as conn:
        return conn.execute(CLAIM_SQL, {"queue": queue}).fetchone()


def complete(job_id: int) -> None:
    with pool.connection() as conn:
        conn.execute("UPDATE jobs SET status = 'DONE', locked_at = NULL, updated_at = now() WHERE id = %s", (job_id,))


def fail(job: dict[str, Any], error: str) -> bool:
    """Record a failure. Returns True when the job will not be retried."""
    final = job["attempts"] >= job["max_attempts"]
    with pool.connection() as conn:
        if final:
            conn.execute(
                "UPDATE jobs SET status = 'FAILED', locked_at = NULL, last_error = %s, updated_at = now() WHERE id = %s",
                (error, job["id"]),
            )
        else:
            conn.execute(
                """UPDATE jobs SET status = 'QUEUED', locked_at = NULL, last_error = %s, updated_at = now(),
                   run_at = now() + make_interval(secs => %s) WHERE id = %s""",
                (error, 30 * job["attempts"], job["id"]),
            )
    return final


def run_loop(
    queue: str,
    handler: Callable[[dict[str, Any]], None],
    on_final_failure: Callable[[dict[str, Any], str], None],
    stop: threading.Event,
) -> None:
    while not stop.is_set():
        job = None
        try:
            job = claim(queue)
            if job is None:
                stop.wait(1.0)
                continue
            payload = job["payload"] if isinstance(job["payload"], dict) else json.loads(job["payload"])
            handler(payload)
            complete(job["id"])
        except Exception as exc:  # noqa: BLE001
            log.exception("Job %s on %s failed", job and job["id"], queue)
            if job is None:
                time.sleep(5)
                continue
            try:
                if fail(job, str(exc)[:2000]):
                    payload = job["payload"] if isinstance(job["payload"], dict) else json.loads(job["payload"])
                    on_final_failure(payload, str(exc)[:2000])
            except Exception:  # noqa: BLE001
                log.exception("Could not record failure for job %s", job["id"])
