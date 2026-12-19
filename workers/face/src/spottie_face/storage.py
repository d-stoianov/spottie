"""Object storage: the S3 bucket in production, or a local folder in dev (same keys as the API, see apps/api/src/lib/storage.ts)."""

import os
from pathlib import Path

from .settings import settings

if settings.driver == "s3":
    import boto3
    from botocore.config import Config

    _s3 = boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_access_key_id,
        aws_secret_access_key=settings.s3_secret_access_key,
        config=Config(
            s3={"addressing_style": "path" if settings.s3_force_path_style else "virtual"},
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
            retries={"max_attempts": 5, "mode": "standard"},
        ),
    )


def _local(key: str) -> Path:
    root = settings.local_root
    path = (root / key).resolve()
    if root not in path.parents:
        raise ValueError(f"Invalid storage key: {key}")
    return path


def get_bytes(key: str) -> bytes:
    if settings.driver == "local":
        return _local(key).read_bytes()
    return _s3.get_object(Bucket=settings.s3_bucket, Key=key)["Body"].read()


def put_bytes(key: str, data: bytes, content_type: str) -> None:
    if settings.driver == "local":
        path = _local(key)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_name(f"{path.name}.{os.getpid()}.part")
        tmp.write_bytes(data)
        tmp.replace(path)
        return
    _s3.put_object(Bucket=settings.s3_bucket, Key=key, Body=data, ContentType=content_type)
