"""Pipeline: vision -> diagnosis -> safety -> deterministic rules -> final response.

Design rules:
  * Hard rules override the AI. Danger beats uncertainty (block is checked before needs_info).
  * If the safety review itself fails, we fail closed (block), never open.
"""
from __future__ import annotations

import logging

from src.agents import diagnosis_agent, safety_agent, vision_agent
from src.models.schemas import Appliance, DiagnosisResult, PipelineResult, RuleHit, SafetyResult, VisionResult
from src.safety import rules
from src.services import knowledge_base, language_service

log = logging.getLogger(__name__)


def run_pipeline(appliance: Appliance, symptoms: str, images: list[tuple[bytes, str]], language: str = "en", *,
                 vision_fn=vision_agent.run, diagnosis_fn=diagnosis_agent.run, safety_fn=safety_agent.run) -> PipelineResult:
    lang = language_service.normalize(language)

    try:
        vision = vision_fn(appliance, symptoms, images, lang)
    except Exception:
        log.exception("vision agent failed")
        vision = VisionResult(image_quality="poor" if images else "none")

    excerpts = knowledge_base.search(appliance, f"{symptoms} {vision.text()}")
    try:
        diagnosis = diagnosis_fn(appliance, symptoms, vision, excerpts, lang)
    except Exception:
        log.exception("diagnosis agent failed")
        diagnosis = DiagnosisResult(confidence=0.0, questions=[language_service.t("ask_clearer", lang)])

    try:
        safety = safety_fn(appliance, diagnosis, symptoms, vision, lang)
    except Exception:
        log.exception("safety agent failed - failing closed")
        safety = SafetyResult(risk_score=1.0, allow_diy=False, available=False)

    hits: list[RuleHit] = rules.evaluate(appliance.appliance_type, {
        "symptoms": symptoms, "vision": vision.text(), "fault": f"{diagnosis.likely_fault} {diagnosis.fault_category}"})
    if diagnosis.involves_electrical_or_gas:
        hits.append(RuleHit("mains_electricity", rules.load_rules()["categories"][0]["reasons"], "involves_electrical_or_gas", "diagnosis_flag"))
    hits += rules.check_fix_steps(diagnosis.fix_steps)

    risk = rules.apply_risk_floor(appliance.appliance_type, safety.risk_score)
    decision = rules.decide(diagnosis.confidence, risk, safety.allow_diy, hits, safety.reasons, safety.available)

    result = PipelineResult(
        decision=decision.decision, reason_code=decision.reason_code,
        confidence_score=round(diagnosis.confidence, 2), risk_score=round(risk, 2),
        likely_fault=diagnosis.likely_fault, reasons_en=decision.reasons, language=lang,
        rule_hits=[{"rule_id": h.rule_id, "matched": h.matched, "source": h.source} for h in rules.dedupe_hits(hits)],
        vision_observations=vision.observations,
        spare_parts=diagnosis.spare_parts,
        repair_vs_replace=diagnosis.repair_vs_replace,
        repair_vs_replace_note=diagnosis.repair_vs_replace_note,
    )

    if decision.decision == "allow":
        result.headline = language_service.t("headline_allow", lang)
        result.summary, result.fix_steps = diagnosis.summary, diagnosis.fix_steps
    elif decision.decision == "needs_info":
        result.headline = language_service.t("headline_needs_info", lang)
        result.summary = diagnosis.summary
        result.questions = diagnosis.questions or [language_service.t("ask_clearer", lang)]
    else:  # block: never include fix steps
        result.headline = language_service.t("headline_block", lang)
        if decision.reason_code == "hard_rule":
            msgs = [h.reasons.get(lang, h.reasons["en"]) for h in rules.dedupe_hits(hits)]
            result.block_reason = " ".join(msgs)
        elif decision.reason_code == "safety_unavailable":
            result.block_reason = language_service.t("safety_unavailable", lang)
        else:
            result.block_reason = safety.user_reason or language_service.t("generic_block", lang)
    return result
