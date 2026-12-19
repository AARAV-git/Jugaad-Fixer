from __future__ import annotations

from src import config
from src.models.schemas import Appliance, VisionResult
from src.services import bedrock_client as bc


def run(appliance: Appliance, symptoms: str, images: list[tuple[bytes, str]], language: str = "en") -> VisionResult:
    """images: [(bytes, content_type)]. Vision output stays in English (it is internal input for the other agents)."""
    if not images:
        return VisionResult()
    agent = bc.make_agent(bc.load_prompt("vision"), config.VISION_MODEL_ID, max_tokens=800)
    content = [{"text": f"Appliance: {appliance.brand} {appliance.display_model} ({appliance.appliance_type}).\nUser says: {symptoms or '(nothing)'}"}]
    content += [bc.image_block(data, ctype) for data, ctype in images]
    return VisionResult.from_dict(bc.invoke_json(agent, content))
