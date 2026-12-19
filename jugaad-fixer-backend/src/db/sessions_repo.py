"""Sessions table: key = session_id. The technician report lives inside the session record.

status: identified -> processing -> diagnosed | failed   (diagnosing again goes back to processing)
"""
from __future__ import annotations

import time
from datetime import datetime, timezone

from src import config
from src.db import dynamo_client
from src.models.schemas import Appliance

RESULT_FIELDS = ("decision", "headline", "confidence_score", "risk_score", "likely_fault", "summary",
                 "fix_steps", "questions", "block_reason", "spare_parts", "repair_vs_replace",
                 "repair_vs_replace_note", "language")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _table():
    return dynamo_client.table(config.SESSIONS_TABLE)


def create_session(session_id: str, appliance: Appliance, language: str, sticker_key: str | None) -> dict:
    item = {
        "session_id": session_id,
        "created_at": _now(),
        "updated_at": _now(),
        "ttl": int(time.time()) + config.SESSION_TTL_DAYS * 86400,
        "status": "identified",
        "appliance": appliance.to_dict(),
        "language": language,
        "sticker_image_key": sticker_key,
    }
    _table().put_item(Item=dynamo_client.to_dynamo(item))
    return item


def get_session(session_id: str) -> dict | None:
    item = _table().get_item(Key={"session_id": session_id}).get("Item")
    return dynamo_client.from_dynamo(item) if item else None


def _merge(session_id: str, updates: dict, remove: tuple[str, ...] = ()) -> dict:
    session = get_session(session_id)
    if session is None:
        raise LookupError(f"session {session_id} not found")
    for key in remove:
        session.pop(key, None)
    session.update(updates)
    session["updated_at"] = _now()
    _table().put_item(Item=dynamo_client.to_dynamo(session))
    return session


def is_processing(session: dict) -> bool:
    """True while a diagnosis is genuinely in flight (a stale one may be re-submitted)."""
    return session.get("status") == "processing" and \
        time.time() - float(session.get("processing_started_at", 0)) < config.PROCESSING_STALE_SECONDS


def mark_processing(session_id: str, symptoms: str, image_keys: list[str], language: str) -> dict:
    """Start a (re-)diagnosis: clears any previous result and report so a poller never reads stale data."""
    return _merge(session_id, {
        "status": "processing", "processing_started_at": int(time.time()),
        "symptoms": symptoms, "image_keys": image_keys, "language": language,
    }, remove=("result", "report", "decision", "error"))


def mark_failed(session_id: str, message: str) -> dict:
    return _merge(session_id, {"status": "failed", "error": message}, remove=("result", "report", "decision"))


def save_diagnosis(session_id: str, symptoms: str, image_keys: list[str], language: str, result: dict) -> dict:
    return _merge(session_id, {
        "status": "diagnosed",
        "symptoms": symptoms,
        "image_keys": image_keys,
        "language": language,
        "vision_observations": result.get("vision_observations", []),
        "spare_parts": result.get("spare_parts", []),
        "repair_vs_replace": result.get("repair_vs_replace", "inspect"),
        "repair_vs_replace_note": result.get("repair_vs_replace_note", ""),
        "diagnosis": {"likely_fault": result["likely_fault"], "summary": result.get("summary", "")},
        "confidence_score": result["confidence_score"],
        "risk_score": result["risk_score"],
        "decision": result["decision"],
        "decision_reason_code": result["reason_code"],
        "decision_reasons": result.get("reasons_en", []),
        "rule_hits": result.get("rule_hits", []),
        "result": {k: result.get(k) for k in RESULT_FIELDS},   # exactly what the app shows
    }, remove=("error", "report"))


def save_report(session_id: str, report: dict) -> dict:
    return _merge(session_id, {"report": report})


def public_view(session: dict) -> dict:
    """What GET /sessions/{id} returns: no internal keys, no scores/rule hits beyond the result block."""
    appliance = session.get("appliance") or {}
    out = {
        "session_id": session["session_id"],
        "status": session.get("status", "identified"),
        "language": session.get("language"),
        "symptoms": session.get("symptoms", ""),
        "appliance": {"brand": appliance.get("brand"), "model": appliance.get("display_model"),
                      "type": appliance.get("appliance_type"), "specs": appliance.get("specs", {}),
                      "manual": appliance.get("manual_file")},
    }
    if session.get("status") == "diagnosed" and session.get("result"):
        out["result"] = {**session["result"], "report_available": session["result"].get("decision") == "block"}
    if session.get("status") == "failed":
        out["error"] = session.get("error") or "The diagnosis could not be completed."
    return out
