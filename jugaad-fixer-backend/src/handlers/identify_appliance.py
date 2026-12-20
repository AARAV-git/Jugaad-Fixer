"""POST /identify - sticker photo (or typed model number) -> appliance + manual + new session."""
import logging
import uuid

from src.db import appliances_repo, sessions_repo
from src.handlers import responses
from src.models.schemas import Appliance
from src.services import language_service, s3_service, textract_service

log = logging.getLogger(__name__)

TYPE_ALIASES = {
    "ceiling fan": "fan",
    "ceiling_fan": "fan",
    "table fan": "fan",
    "pedestal fan": "fan",
    "fan": "fan",
    "water heater": "geyser",
    "geyser": "geyser",
    "mixer grinder": "mixer",
    "mixer": "mixer",
}

BUNDLED_MANUALS = {"fan": "fan.md", "geyser": "geyser.md", "mixer": "mixer.md"}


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

    sticker_key = None
    image_data: tuple[bytes, str] | None = None
    if body.get("image_base64"):
        data, ctype, ext = responses.read_image(body)
        image_data = (data, ctype)
        sticker_key = s3_service.upload_bytes(f"sessions/{session_id}/sticker.{ext}", data, ctype)
        try:
            lines = textract_service.extract_lines(data)
            candidates += textract_service.extract_model_candidates(lines)
        except Exception:
            log.exception("textract failed; will try Bedrock Vision fallback")

    custom_type = TYPE_ALIASES.get((body.get("appliance_type") or "").strip().lower(), (body.get("appliance_type") or "").strip().lower())
    custom_brand = (body.get("brand") or "").strip()

    appliance = appliances_repo.find_best(candidates) if candidates else None
    if appliance is None and typed.lower() in TYPE_ALIASES:
        custom_type = TYPE_ALIASES[typed.lower()]

    if appliance is None and image_data is not None:
        try:
            vision = textract_service.extract_with_bedrock(*image_data)
            v_models = [str(m).strip() for m in (vision.get("model_numbers") or []) if str(m).strip()]
            candidates = v_models + candidates
            if v_models:
                appliance = appliances_repo.find_best(v_models)
            if appliance is None and not custom_type:
                v_type = str(vision.get("appliance_type") or "").strip().lower()
                if v_type and v_type != "empty":
                    custom_type = TYPE_ALIASES.get(v_type, v_type)
                elif v_models or qr_text or candidates:
                    custom_type = "other"
                if not custom_brand:
                    custom_brand = str(vision.get("brand") or "").strip()
                if not typed and v_models:
                    typed = v_models[0]
        except Exception:
            log.exception("bedrock sticker fallback failed")
            if not custom_type and (qr_text or candidates):
                custom_type = "other"

    if not candidates and not custom_type:
        if image_data is not None:
            return responses.respond(200, {"found": False, "candidates": [], "message": language_service.t("not_found", language)})
        raise responses.BadRequest("Send image_base64 (sticker photo), model_number, or appliance_type")

    if appliance is None and custom_type:
        brand = custom_brand or "Generic"
        display_model = typed or qr_text or "Standard"
        appliance = Appliance(
            model_number=appliances_repo.normalize_model(display_model) or "CUSTOM",
            display_model=display_model,
            brand=brand,
            appliance_type=custom_type,
            manual_file=BUNDLED_MANUALS.get(custom_type, ""),
        )
    if appliance is None:
        return responses.respond(200, {"found": False, "candidates": candidates[:8], "message": language_service.t("not_found", language)})

    sessions_repo.create_session(session_id, appliance, language, sticker_key)
    return responses.respond(200, {"found": True, "session_id": session_id, "appliance": appliance.public(), "language": language})
