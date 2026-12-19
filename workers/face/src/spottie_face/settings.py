from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

def _root_env() -> Path | None:
    # Walk up to the monorepo root when running from a checkout; absent in containers.
    for parent in Path(__file__).resolve().parents:
        if (parent / "pnpm-workspace.yaml").exists():
            return parent / ".env"
    return None


ROOT_ENV = _root_env()


class Settings(BaseSettings):
    # Locally the monorepo's root .env is shared with the API; in containers
    # the platform injects variables directly.
    model_config = SettingsConfigDict(env_file=ROOT_ENV, extra="ignore")

    database_url: str
    # Same switch as the API: "local" (files in local_storage_dir, relative to the repo root) or "s3".
    # Default: s3 when S3_ENDPOINT is set, else local.
    storage_driver: str | None = None
    local_storage_dir: str = ".storage"
    s3_endpoint: str | None = None
    s3_region: str = "auto"
    s3_bucket: str = ""
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_force_path_style: bool = False

    @property
    def driver(self) -> str:
        return self.storage_driver or ("s3" if self.s3_endpoint else "local")

    @property
    def local_root(self) -> Path:
        base = ROOT_ENV.parent if ROOT_ENV else Path.cwd()
        return (base / self.local_storage_dir).resolve()

    worker_token: str
    # WORKER_PORT wins so the worker can share a .env with the API's PORT.
    port: int = Field(default=8800, validation_alias=AliasChoices("WORKER_PORT", "PORT"))
    worker_concurrency: int = 1

    model_name: str = "buffalo_l"
    model_root: str = str(Path.home() / ".insightface")
    # Detector input sizes, run together and merged: 640 finds close-ups, 1280 finds the small
    # faces of group and wide shots (a 40 px face in a 2560 px photo is 10 px at 640 alone).
    det_sizes: list[int] = [640, 1280]
    # Faces below these are dropped. Faces kept but under 0.5 / 32 px are "weak": the API counts
    # their scores for less (see WEAK_FACE_* in apps/api/src/lib/match.ts).
    min_det_score: float = 0.3
    min_face_px: int = 20
    max_side: int = 2560

    # Content filter (NudeNet). A photo is hidden when any of these labels is
    # detected with at least this confidence.
    nsfw_filter: bool = True
    nsfw_threshold: float = 0.65
    nsfw_labels: str = (
        "FEMALE_GENITALIA_EXPOSED,MALE_GENITALIA_EXPOSED,FEMALE_BREAST_EXPOSED,"
        "ANUS_EXPOSED,BUTTOCKS_EXPOSED"
    )
    thumb_side: int = 800


settings = Settings()  # type: ignore[call-arg]
