"""HTTP API (selfie embedding, health) plus background job threads."""

import logging
import secrets
import socket
import threading
from contextlib import asynccontextmanager

import uvicorn
from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from . import jobs, process
from .db import pool
from .engine import FaceEngine, UnreadableImage, decode
from .memory import release_free_memory
from .moderation import ContentFilter
from .settings import settings

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("spottie_face")

state: dict[str, FaceEngine] = {}
stop = threading.Event()


@asynccontextmanager
async def lifespan(_: FastAPI):
    pool.open()
    engine = await run_in_threadpool(FaceEngine)
    content_filter = await run_in_threadpool(ContentFilter) if settings.nsfw_filter else None
    state["engine"] = engine

    def handle(payload: dict) -> None:
        try:
            process.process_photo(engine, payload, content_filter)
        finally:
            release_free_memory()

    threads = [
        threading.Thread(
            target=jobs.run_loop,
            args=(process.QUEUE, handle, process.on_final_failure, stop),
            name=f"face-job-{i}",
            daemon=True,
        )
        for i in range(settings.worker_concurrency)
    ]
    for t in threads:
        t.start()
    log.info("Worker ready: %d job thread(s), HTTP on :%d", len(threads), settings.port)
    yield
    stop.set()
    for t in threads:
        t.join(timeout=30)
    pool.close()


app = FastAPI(title="spottie face worker", lifespan=lifespan)


def require_token(authorization: str = Header(default="")) -> None:
    if not secrets.compare_digest(authorization, f"Bearer {settings.worker_token}"):
        raise HTTPException(status_code=401, detail="Unauthorized")


@app.get("/health")
def health() -> dict[str, bool]:
    return {"ok": "engine" in state}


@app.post("/embed", dependencies=[Depends(require_token)])
async def embed(image: UploadFile = File(...)) -> dict:
    engine = state.get("engine")
    if engine is None:
        raise HTTPException(status_code=503, detail="Model is loading")
    data = await image.read()

    def work() -> list[dict]:
        decoded = decode(data)
        return [
            {"bbox": f.bbox, "det_score": f.det_score, "embedding": f.embedding.tolist()}
            for f in engine.detect(decoded.image, pad_retry=True)
        ]

    try:
        faces = await run_in_threadpool(work)
    except UnreadableImage as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        await run_in_threadpool(release_free_memory)
    return {"faces": faces}


def _listen_socket(port: int) -> socket.socket:
    """Dual-stack listener: Railway's private network is IPv6, Docker networks are IPv4.

    asyncio would set IPV6_V6ONLY on a "::" bind, so build the socket ourselves.
    """
    try:
        sock = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
        sock.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("::", port))
    except OSError:
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("0.0.0.0", port))
    return sock


def run() -> None:
    server = uvicorn.Server(uvicorn.Config(app, log_level="info"))
    server.run(sockets=[_listen_socket(settings.port)])


if __name__ == "__main__":
    run()
