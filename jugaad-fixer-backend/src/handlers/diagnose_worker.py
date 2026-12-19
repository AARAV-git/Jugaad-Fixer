"""Async worker (invoked by /diagnose, never by API Gateway): runs the agent pipeline and stores the result."""
import logging

from src.agents import orchestrator
from src.db import sessions_repo
from src.models.schemas import Appliance
from src.services import report_service, s3_service

log = logging.getLogger()
log.setLevel(logging.INFO)


def lambda_handler(event, context):
    session_id = event["session_id"]
    try:
        session = sessions_repo.get_session(session_id)
        if session is None or session.get("status") != "processing":
            log.warning("nothing to do for session %s (status=%s)", session_id, (session or {}).get("status"))
            return {"ok": False}

        keys = session.get("image_keys") or []
        images = [s3_service.download_bytes(k) for k in keys]
        appliance = Appliance.from_item(session["appliance"])
        symptoms, language = session.get("symptoms", ""), session.get("language", "en")

        result = orchestrator.run_pipeline(appliance, symptoms, images, language).to_dict()
        session = sessions_repo.save_diagnosis(session_id, symptoms, keys, language, result)
        if result["decision"] == "block":
            sessions_repo.save_report(session_id, report_service.build_report(session))
        return {"ok": True, "decision": result["decision"]}
    except Exception:
        # Infrastructure failure (the agents themselves already fail closed). Mark it so the app stops waiting.
        log.exception("diagnosis worker failed for %s", session_id)
        try:
            sessions_repo.mark_failed(session_id, "The diagnosis could not be completed. Please try again.")
        except Exception:
            log.exception("could not mark session %s as failed", session_id)
        return {"ok": False}
