"""POST /identify - sticker photo (or typed model number) -> appliance + manual + new session."""
import logging
import uuid

from src.db import appliances_repo, sessions_repo
from src.handlers import responses
from src.services import language_service, s3_service, textract_service

log = logging.getLogger(__name__)


@responses.handle
def lambda_handler(event, context):
    body = responses.parse_json_body(event)
    language = language_service.normalize(body.get("language"))
    session_id = uuid.uuid4().hex

    candidates: list[str] = []
    typed = (body.get("model_number") or "").strip()
    if typed:
        candidates.append(typed)

    sticker_key = None
    if body.get("image_base64"):
        data, ctype, ext = responses.read_image(body)
        sticker_key = s3_service.upload_bytes(f"sessions/{session_id}/sticker.{ext}", data, ctype)
        try:
            lines = textract_service.extract_lines(data)
            candidates += textract_service.extract_model_candidates(lines)
        except Exception:
            log.exception("textract failed; falling back to typed model number only")

    if not candidates:
        raise responses.BadRequest("Send image_base64 (sticker photo) or model_number")

    appliance = appliances_repo.find_best(candidates)
    if appliance is None:
        return responses.respond(200, {"found": False, "candidates": candidates[:8], "message": language_service.t("not_found", language)})

    sessions_repo.create_session(session_id, appliance, language, sticker_key)
    return responses.respond(200, {"found": True, "session_id": session_id, "appliance": appliance.public(), "language": language})
