"""Small helpers shared by the Lambda handlers."""
from __future__ import annotations

import base64
import binascii
import functools
import json
import logging
from decimal import Decimal

from src import config

log = logging.getLogger()
log.setLevel(logging.INFO)

CORS = {"Access-Control-Allow-Origin": config.ALLOWED_ORIGIN, "Access-Control-Allow-Headers": "Content-Type,x-api-key",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS"}
ALLOWED_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


class BadRequest(Exception):
    pass


class NotFound(Exception):
    pass


def _default(o):
    if isinstance(o, Decimal):
        return int(o) if o == o.to_integral_value() else float(o)
    return str(o)


def respond(status: int, body: dict) -> dict:
    return {"statusCode": status, "headers": {"Content-Type": "application/json", **CORS},
            "body": json.dumps(body, default=_default, ensure_ascii=False)}


def parse_json_body(event: dict) -> dict:
    raw = event.get("body") or "{}"
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8")
    try:
        body = json.loads(raw)
    except json.JSONDecodeError as e:
        raise BadRequest(f"Body must be valid JSON: {e}")
    if not isinstance(body, dict):
        raise BadRequest("Body must be a JSON object")
    return body


def read_image(item: dict) -> tuple[bytes, str, str]:
    """item: {"image_base64": "...", "content_type": "image/jpeg"} -> (bytes, content_type, extension)."""
    b64 = item.get("image_base64")
    if not b64 or not isinstance(b64, str):
        raise BadRequest("image_base64 is required")
    ctype = (item.get("content_type") or "image/jpeg").lower()
    if b64.startswith("data:"):  # data URL from a browser
        header, _, b64 = b64.partition(",")
        ctype = header[5:].split(";")[0] or ctype
    if ctype not in ALLOWED_TYPES:
        raise BadRequest(f"content_type must be one of {sorted(ALLOWED_TYPES)}")
    try:
        data = base64.b64decode(b64, validate=False)
    except (binascii.Error, ValueError):
        raise BadRequest("image_base64 is not valid base64")
    if not data:
        raise BadRequest("image is empty")
    if len(data) > config.MAX_IMAGE_BYTES:
        raise BadRequest(f"image is larger than {config.MAX_IMAGE_BYTES // 1_000_000} MB; please compress it")
    return data, ctype, ALLOWED_TYPES[ctype]


def handle(fn):
    @functools.wraps(fn)
    def wrapper(event, context):
        if (event.get("httpMethod") or "").upper() == "OPTIONS":
            return respond(200, {})
        try:
            return fn(event, context)
        except BadRequest as e:
            return respond(400, {"error": str(e)})
        except NotFound as e:
            return respond(404, {"error": str(e)})
        except Exception:
            log.exception("unhandled error")
            return respond(500, {"error": "Something went wrong on our side. Please try again."})
    return wrapper
