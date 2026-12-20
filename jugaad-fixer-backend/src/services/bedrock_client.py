"""Thin wrapper to build Strands agents on Amazon Bedrock and parse their JSON replies."""
from __future__ import annotations

import json
import re
from pathlib import Path

from src import config

PROMPT_DIR = Path(__file__).resolve().parent.parent / "agents" / "prompts"
_FORMATS = {"image/jpeg": "jpeg", "image/jpg": "jpeg", "image/png": "png", "image/webp": "webp", "image/gif": "gif"}


def load_prompt(name: str, language_instruction: str = "") -> str:
    text = (PROMPT_DIR / f"{name}.txt").read_text(encoding="utf-8")
    return text.replace("<<LANGUAGE_INSTRUCTION>>", language_instruction)


def make_agent(system_prompt: str, model_id: str, temperature: float = 0.2, max_tokens: int = 1500):
    from strands import Agent
    from strands.models import BedrockModel

    model = BedrockModel(model_id=model_id, region_name=config.BEDROCK_REGION, temperature=temperature, max_tokens=max_tokens)
    return Agent(model=model, system_prompt=system_prompt, callback_handler=None)  # fresh agent per request: no shared history


def image_block(data: bytes, content_type: str) -> dict:
    return {"image": {"format": _FORMATS.get(content_type, "jpeg"), "source": {"bytes": data}}}


def extract_json(text: str) -> dict:
    cleaned = re.sub(r"```(?:json)?", "", text).strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start == -1 or end <= start:
        raise ValueError(f"No JSON object in model reply: {text[:200]!r}")
    return json.loads(cleaned[start:end + 1])


FALLBACK_MODELS = ("us.amazon.nova-pro-v1:0", "us.amazon.nova-lite-v1:0")


def invoke_json(agent, content) -> dict:
    """content: a string, or a list of Bedrock content blocks (text + images)."""
    try:
        return extract_json(str(agent(content)))
    except Exception:
        from strands import Agent
        from strands.models import BedrockModel

        sys_prompt = getattr(agent, "system_prompt", "") or ""
        for fallback_id in FALLBACK_MODELS:
            try:
                model = BedrockModel(model_id=fallback_id, region_name=config.BEDROCK_REGION, temperature=0.1, max_tokens=1500)
                fb = Agent(model=model, system_prompt=sys_prompt, callback_handler=None)
                return extract_json(str(fb(content)))
            except Exception:
                continue
        raise
