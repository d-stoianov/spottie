# syntax=docker/dockerfile:1
# spottie face worker. Build context: the repo root (as on Railway).
#   builder  compile deps (insightface has a C extension) into a venv
#   runner   slim runtime with the venv + the buffalo_l model baked in

FROM python:3.12-slim-bookworm AS builder
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY --from=ghcr.io/astral-sh/uv:0.9 /uv /usr/local/bin/uv
RUN apt-get update \
  && apt-get install -y --no-install-recommends build-essential \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY workers/face/pyproject.toml workers/face/uv.lock ./
RUN uv sync --no-install-project --no-dev
COPY workers/face/src ./src
RUN uv sync --no-dev

FROM python:3.12-slim-bookworm AS runner
RUN apt-get update \
  && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /app /app
ENV PATH=/app/.venv/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    MODEL_ROOT=/models \
    PORT=8800
# Bake the model (~280 MB) into the image so cold starts don't download it.
RUN python -c "from insightface.app import FaceAnalysis; FaceAnalysis(name='buffalo_l', root='/models', allowed_modules=['detection','recognition'], providers=['CPUExecutionProvider'])" \
  && rm -f /models/models/*.zip
EXPOSE 8800
CMD ["spottie-face"]
