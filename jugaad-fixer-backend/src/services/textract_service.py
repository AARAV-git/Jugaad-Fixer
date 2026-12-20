"""Reads the model-number sticker with Textract."""
from __future__ import annotations

import re

from src import config

_client = None

LABELLED = re.compile(r"(?:MODEL(?:\s*(?:NO|NUMBER|NAME))?|MOD|M/N|TYPE)\s*[.:\-#]*\s*([A-Z0-9][A-Z0-9\-/\.]{2,})", re.I)
LABEL_ONLY = re.compile(r"^\s*(?:MODEL(?:\s*(?:NO|NUMBER|NAME))?|MOD|M/N)\s*[.:\-#]*\s*$", re.I)
TOKEN = re.compile(r"[A-Z0-9][A-Z0-9\-/]{3,}", re.I)


def extract_lines(image_bytes: bytes) -> list[str]:
    global _client
    if _client is None:
        import boto3
        _client = boto3.client("textract", region_name=config.AWS_REGION)
    resp = _client.detect_document_text(Document={"Bytes": image_bytes})
    return [b["Text"] for b in resp.get("Blocks", []) if b.get("BlockType") == "LINE"]


def extract_model_candidates(lines: list[str]) -> list[str]:
    """Most likely model numbers first: labelled values ('Model No: AW-15V'), then any letter+digit token."""
    labelled: list[str] = []
    generic: list[str] = []
    for i, line in enumerate(lines):
        m = LABELLED.search(line)
        if m:
            labelled.append(m.group(1).strip(".-/"))
        elif LABEL_ONLY.match(line) and i + 1 < len(lines):
            nxt = TOKEN.search(lines[i + 1])
            if nxt:
                labelled.append(nxt.group(0))
        for tok in TOKEN.findall(line):
            if any(c.isalpha() for c in tok) and any(c.isdigit() for c in tok):
                generic.append(tok)
    seen, out = set(), []
    for c in labelled + generic:
        key = re.sub(r"[^A-Z0-9]", "", c.upper())
        if key and key not in seen:
            seen.add(key)
            out.append(c)
    return out


def extract_with_bedrock(image_bytes: bytes, content_type: str) -> dict:
    """Fallback when Textract fails or misses curved/angled stickers: read model, brand, and type with Bedrock Vision."""
    import boto3
    from src.services import bedrock_client as bc

    prompt = (
        "Identify the appliance/product from this photo (sticker, label, QR code, or the appliance itself). Reply with JSON only:\n"
        '{"model_numbers": ["exact model/serial/QR codes seen, or empty list"], "brand": "brand name or empty", '
        '"appliance_type": "one of: geyser, mixer, fan, refrigerator, washing_machine, ac, microwave, iron, headphones, speaker, tv, laptop, other"}'
    )
    fmt = bc._FORMATS.get(content_type, "jpeg")
    client = boto3.client("bedrock-runtime", region_name=config.BEDROCK_REGION)
    last_err: Exception | None = None
    for model_id in (config.VISION_MODEL_ID, *bc.FALLBACK_MODELS):
        try:
            resp = client.converse(
                modelId=model_id,
                system=[{"text": prompt}],
                messages=[{"role": "user", "content": [
                    {"image": {"format": fmt, "source": {"bytes": image_bytes}}},
                    {"text": "Identify the appliance type, brand, and any model number."},
                ]}],
                inferenceConfig={"temperature": 0.0, "maxTokens": 300},
            )
            text = "".join(b.get("text", "") for b in resp["output"]["message"]["content"])
            return bc.extract_json(text)
        except Exception as e:
            last_err = e
    raise last_err or RuntimeError("Bedrock vision failed")
