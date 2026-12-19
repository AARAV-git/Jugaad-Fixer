"""Builds the shareable technician report from a session record."""
from __future__ import annotations

from datetime import datetime, timezone

from src.services import s3_service


def build_report(session: dict) -> dict:
    appliance = session.get("appliance", {})
    low, high = (appliance.get("typical_service_cost_inr") or [300, 800])[:2]
    why = session.get("decision_reasons", [])
    fault = session.get("diagnosis", {}).get("likely_fault", "Unknown")
    conf, risk = session.get("confidence_score", 0), session.get("risk_score", 0)
    report = {
        "title": "Jugaad Fixer - technician escalation report",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "session_id": session.get("session_id"),
        "appliance": {"brand": appliance.get("brand"), "model": appliance.get("display_model"), "type": appliance.get("appliance_type")},
        "likely_fault": fault,
        "confidence_score": conf,
        "risk_score": risk,
        "decision": session.get("decision"),
        "why_escalated": why,
        "customer_description": session.get("symptoms", ""),
        "observations_from_photo": session.get("vision_observations", []),
        "spare_parts": session.get("spare_parts", []),
        "repair_vs_replace": session.get("repair_vs_replace", "inspect"),
        "repair_vs_replace_note": session.get("repair_vs_replace_note", ""),
        "image_keys": session.get("image_keys", []),
        "cost_estimate": {
            "min_inr": low, "max_inr": high, "is_estimate": True,
            "note": "Rough visit-and-repair range for this appliance type. Not a quote; the technician will confirm after inspection.",
        },
    }
    report["share_text"] = _share_text(report)
    return report


def _share_text(r: dict) -> str:
    a = r["appliance"]
    lines = [
        "*Jugaad Fixer - service request*",
        f"Appliance: {a['brand']} {a['model']} ({a['type']})",
        f"Likely fault: {r['likely_fault']}",
        f"AI confidence: {r['confidence_score']:.0%} | Home-fix risk: {r['risk_score']:.0%}",
        "Why a technician is needed:",
        *[f"- {x}" for x in r["why_escalated"]],
    ]
    if r["customer_description"]:
        lines.append(f"Customer says: {r['customer_description']}")
    c = r["cost_estimate"]
    lines.append(f"Rough cost (estimate only): Rs {c['min_inr']}-{c['max_inr']}")
    return "\n".join(lines)


def with_image_urls(report: dict) -> dict:
    out = dict(report)
    out["image_urls"] = [s3_service.presigned_url(k) for k in report.get("image_keys", [])]
    return out
