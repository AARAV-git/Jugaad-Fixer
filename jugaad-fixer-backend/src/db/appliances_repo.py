"""Appliances table: key = model_number (normalised, e.g. AW-15V -> AW15V)."""
from __future__ import annotations

import json
import re

from src import config
from src.db import dynamo_client
from src.models.schemas import Appliance


def normalize_model(value: str) -> str:
    return re.sub(r"[^A-Z0-9]", "", (value or "").upper())


def get_by_model(model: str) -> Appliance | None:
    key = normalize_model(model)
    if not key:
        return None
    item = dynamo_client.table(config.APPLIANCES_TABLE).get_item(Key={"model_number": key}).get("Item")
    return Appliance.from_item(dynamo_client.from_dynamo(item)) if item else None


def scan_all() -> list[Appliance]:
    items = dynamo_client.table(config.APPLIANCES_TABLE).scan().get("Items", [])  # tiny table (3 appliances)
    return [Appliance.from_item(dynamo_client.from_dynamo(i)) for i in items]


def find_best(candidates: list[str]) -> Appliance | None:
    """Exact match first; then tolerate OCR noise (extra/missing characters around the model number)."""
    for c in candidates:
        found = get_by_model(c)
        if found:
            return found
    norm = [normalize_model(c) for c in candidates if len(normalize_model(c)) >= 4]
    if not norm:
        return None
    for appliance in scan_all():
        key = appliance.model_number
        if any(key in n or n in key for n in norm):
            return appliance
    return None


def put(appliance: Appliance) -> None:
    dynamo_client.table(config.APPLIANCES_TABLE).put_item(Item=dynamo_client.to_dynamo(appliance.to_dict()))


def load_seed_files() -> list[Appliance]:
    """Read data/appliances/*.json (used by scripts/seed_db.py and the tests)."""
    out = []
    for path in sorted(config.APPLIANCES_DIR.glob("*.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        raw["display_model"] = raw["model"]
        raw["model_number"] = normalize_model(raw["model"])
        raw.pop("model")
        out.append(Appliance.from_item(raw))
    return out
