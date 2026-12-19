"""Independent safety scorer. It never sees the diagnosis agent's confidence or reasoning, only the proposed fault and steps."""
from __future__ import annotations

import json

from src import config
from src.models.schemas import Appliance, DiagnosisResult, SafetyResult, VisionResult
from src.services import bedrock_client as bc
from src.services import language_service


def run(appliance: Appliance, diagnosis: DiagnosisResult, symptoms: str, vision: VisionResult, language: str = "en") -> SafetyResult:
    agent = bc.make_agent(bc.load_prompt("safety", language_service.instruction(language)), config.SAFETY_MODEL_ID, temperature=0.0, max_tokens=800)
    payload = {
        "appliance_type": appliance.appliance_type,
        "proposed_fault": diagnosis.likely_fault,
        "fault_category": diagnosis.fault_category,
        "user_description": symptoms,
        "visual_observations": vision.observations,
        "visible_hazard_cues": vision.hazard_cues,
        "proposed_diy_steps": diagnosis.fix_steps,
    }
    return SafetyResult.from_dict(bc.invoke_json(agent, json.dumps(payload, ensure_ascii=False)))
