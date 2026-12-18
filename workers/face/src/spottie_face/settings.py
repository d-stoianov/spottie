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
    s3_endpoint: str
    s3_region: str = "auto"
    s3_bucket: str
    s3_access_key_id: str
    s3_secret_access_key: str
    s3_force_path_style: bool = False

    worker_token: str
    # WORKER_PORT wins so the worker can share a .env with the API's PORT.
    port: int = Field(default=8800, validation_alias=AliasChoices("WORKER_PORT", "PORT"))
    worker_concurrency: int = 1

    model_name: str = "buffalo_l"
    model_root: str = str(Path.home() / ".insightface")
    det_size: int = 640
    # Faces below these are too small or blurry to match reliably.
    min_det_score: float = 0.5
    min_face_px: int = 32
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
