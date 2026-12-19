"""Deterministic safety layer. These rules override the AI: an LLM can be talked into unsafe advice, keyword rules cannot."""
from __future__ import annotations

import json
import re
from functools import lru_cache

from src import config
from src.models.schemas import Decision, RuleHit


@lru_cache(maxsize=1)
def load_rules() -> dict:
    with open(config.SAFETY_RULES_FILE, encoding="utf-8") as f:
        return json.load(f)


def _matcher(keyword: str):
    """ASCII keywords match whole words (so 'gas' does not match 'gasket'); Devanagari matches as substring."""
    kw = keyword.lower()
    if kw.isascii():
        pattern = re.compile(r"(?<![a-z0-9])" + re.escape(kw) + r"(?:s|es)?(?![a-z0-9])", re.IGNORECASE)
        return lambda text: (m.group(0) if (m := pattern.search(text)) else None)
    return lambda text: kw if kw in text.lower() else None


@lru_cache(maxsize=None)
def _compiled(category_id: str) -> tuple:
    rules = load_rules()
    for cat in rules["categories"]:
        if cat["id"] == category_id:
            return tuple((kw, _matcher(kw)) for kw in cat["keywords"])
    return ()


def evaluate(appliance_type: str, texts: dict[str, str]) -> list[RuleHit]:
    """texts: {"symptoms": ..., "vision": ..., "fault": ...}. Returns every rule that fired."""
    hits: list[RuleHit] = []
    for cat in load_rules()["categories"]:
        types = cat.get("appliance_types")
        if types and appliance_type not in types:
            continue
        for source, text in texts.items():
            if not text:
                continue
            for kw, match in _compiled(cat["id"]):
                found = match(text)
                if found:
                    hits.append(RuleHit(cat["id"], cat["reasons"], found, source))
                    break
    return hits


def check_fix_steps(steps: list[str]) -> list[RuleHit]:
    """Block if the proposed DIY steps tell the user to touch electrical/gas internals."""
    text = " ".join(steps)
    for kw in load_rules().get("forbidden_step_keywords", []):
        found = _matcher(kw)(text)
        if found:
            reasons = load_rules()["categories"][0]["reasons"]
            return [RuleHit("unsafe_step", reasons, found, "fix_steps")]
    return []


def apply_risk_floor(appliance_type: str, risk: float) -> float:
    floor = load_rules().get("risk_floor", {}).get(appliance_type, 0.0)
    return max(risk, floor)


def dedupe_hits(hits: list[RuleHit]) -> list[RuleHit]:
    seen, out = set(), []
    for h in hits:
        if h.rule_id not in seen:
            seen.add(h.rule_id)
            out.append(h)
    return out


def decide(confidence: float, risk: float, allow_diy: bool, hits: list[RuleHit], safety_reasons: list[str] | None = None,
           safety_available: bool = True, min_conf: float | None = None, max_risk: float | None = None) -> Decision:
    """Order matters: rules > safety agent > confidence. Danger always beats uncertainty."""
    min_conf = config.MIN_CONFIDENCE if min_conf is None else min_conf
    max_risk = config.MAX_RISK if max_risk is None else max_risk
    if hits:
        return Decision("block", "hard_rule", [h.reasons["en"] for h in dedupe_hits(hits)])
    if not safety_available:
        return Decision("block", "safety_unavailable", ["Automated safety review was unavailable, so the app failed safe."])
    if not allow_diy or risk >= max_risk:
        reasons = list(safety_reasons or []) or [f"Risk score {risk:.0%} is at or above the {max_risk:.0%} limit for DIY."]
        return Decision("block", "high_risk", reasons)
    if confidence < min_conf:
        return Decision("needs_info", "low_confidence",
                        [f"Diagnosis confidence {confidence:.0%} is below the {min_conf:.0%} threshold."])
    return Decision("allow", "ok", [])
