"""Photo storage."""
from src import config

_client = None


def client():
    global _client
    if _client is None:
        import boto3
        _client = boto3.client("s3", region_name=config.AWS_REGION)
    return _client


def upload_bytes(key: str, data: bytes, content_type: str) -> str:
    client().put_object(Bucket=config.UPLOADS_BUCKET, Key=key, Body=data, ContentType=content_type)
    return key


def presigned_url(key: str, expires: int = 3600) -> str:
    return client().generate_presigned_url("get_object", Params={"Bucket": config.UPLOADS_BUCKET, "Key": key}, ExpiresIn=expires)


def download_bytes(key: str) -> tuple[bytes, str]:
    """Return (bytes, content_type) for a stored photo."""
    obj = client().get_object(Bucket=config.UPLOADS_BUCKET, Key=key)
    return obj["Body"].read(), obj.get("ContentType") or "image/jpeg"
