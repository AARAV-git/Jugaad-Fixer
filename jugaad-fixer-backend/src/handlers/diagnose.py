"""POST /diagnose - validate + store the photos, then hand the work to the async worker (returns 202).

The frontend polls GET /sessions/{id} until status is "diagnosed" (or "failed"). This keeps every API
call far below API Gateway's 29-second limit even though the pipeline makes three Bedrock calls.
"""
import logging

from src import config
from src.db import sessions_repo
from src.handlers import responses
from src.services import language_service, s3_service, worker_service

log = logging.getLogger(__name__)


@responses.handle
def lambda_handler(event, context):
    body = responses.parse_json_body(event)
    session_id = body.get("session_id")
    if not session_id:
        raise responses.BadRequest("session_id is required (call /identify first)")
    session = sessions_repo.get_session(session_id)
    if session is None:
        raise responses.NotFound("Unknown session_id")

    symptoms = (body.get("symptoms") or "").strip()
    language = language_service.normalize(body.get("language") or session.get("language"))

    raw_images = body.get("fault_images") or ([{"image_base64": body["image_base64"], "content_type": body.get("content_type")}]
                                               if body.get("image_base64") else [])
    if len(raw_images) > config.MAX_FAULT_IMAGES:
        raise responses.BadRequest(f"At most {config.MAX_FAULT_IMAGES} photos")
    previous_keys = session.get("image_keys") or []
    if not raw_images and not symptoms and not previous_keys:
        raise responses.BadRequest("Send at least a symptoms description or a fault photo")

    if sessions_repo.is_processing(session):      # double-tap / retry while the worker is still running
        return responses.respond(202, {"session_id": session_id, "status": "processing"})

    keys = list(previous_keys)                     # "add more details" without a new photo reuses the old one
    if raw_images:
        keys = []
        for i, item in enumerate(raw_images, start=1):
            data, ctype, ext = responses.read_image(item)
            keys.append(s3_service.upload_bytes(f"sessions/{session_id}/fault-{i}.{ext}", data, ctype))

    sessions_repo.mark_processing(session_id, symptoms, keys, language)
    try:
        worker_service.start_diagnosis({"session_id": session_id})
    except Exception:
        log.exception("could not start the diagnosis worker")
        sessions_repo.mark_failed(session_id, "Could not start the diagnosis. Please try again.")
        raise
    return responses.respond(202, {"session_id": session_id, "status": "processing"})
