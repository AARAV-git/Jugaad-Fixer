from __future__ import annotations

import json

from src import config
from src.models.schemas import Appliance, DiagnosisResult, VisionResult
from src.services import bedrock_client as bc
from src.services import language_service


def run(appliance: Appliance, symptoms: str, vision: VisionResult, manual_excerpts: list[str], language: str = "en") -> DiagnosisResult:
    agent = bc.make_agent(bc.load_prompt("diagnosis", language_service.instruction(language)), config.DIAGNOSIS_MODEL_ID)
    payload = {
        "appliance": {"brand": appliance.brand, "model": appliance.display_model, "type": appliance.appliance_type},
        "user_description": symptoms,
        "visual_observations": vision.observations,
        "visible_hazard_cues": vision.hazard_cues,
        "image_quality": vision.image_quality,
        "manual_excerpts": manual_excerpts,
    }
    return DiagnosisResult.from_dict(bc.invoke_json(agent, json.dumps(payload, ensure_ascii=False)))
