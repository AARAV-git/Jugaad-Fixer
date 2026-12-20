"""POST /identify - sticker photo (or typed model number) -> appliance + manual + new session."""
import logging
import uuid

from src.db import appliances_repo, sessions_repo
from src.handlers import responses
from src.models.schemas import Appliance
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
    qr_text = (body.get("qr_text") or "").strip()
    if qr_text:
        candidates.append(qr_text)

    has_image = bool(body.get("image_base64"))
    sticker_key = None
    if has_image:
        data, ctype, ext = responses.read_image(body)
        sticker_key = s3_service.upload_bytes(f"sessions/{session_id}/sticker.{ext}", data, ctype)
        try:
            lines = textract_service.extract_lines(data)
            candidates += textract_service.extract_model_candidates(lines)
        except Exception:
            log.exception("textract failed; falling back to typed model number only")

    custom_type = (body.get("appliance_type") or "").strip().lower()
    if not candidates and not custom_type:
        if has_image:
            return responses.respond(200, {"found": False, "candidates": [], "message": language_service.t("not_found", language)})
        raise responses.BadRequest("Send image_base64 (sticker photo), model_number, or appliance_type")

    appliance = appliances_repo.find_best(candidates) if candidates else None
    if appliance is None and custom_type:
        brand = (body.get("brand") or "Generic").strip()
        display_model = typed or qr_text or "Standard"
        appliance = Appliance(
            model_number=appliances_repo.normalize_model(display_model) or "CUSTOM",
            display_model=display_model,
            brand=brand,
            appliance_type=custom_type,
            manual_file="",
        )
    if appliance is None:
        return responses.respond(200, {"found": False, "candidates": candidates[:8], "message": language_service.t("not_found", language)})

    sessions_repo.create_session(session_id, appliance, language, sticker_key)
    return responses.respond(200, {"found": True, "session_id": session_id, "appliance": appliance.public(), "language": language})
