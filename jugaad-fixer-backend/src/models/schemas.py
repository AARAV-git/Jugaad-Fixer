"""Data shapes shared by every layer."""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from typing import Any


def clamp01(value: Any, default: float = 0.0) -> float:
    try:
        x = float(value)
    except (TypeError, ValueError):
        return default
    return max(0.0, min(1.0, x))


def str_list(value: Any) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        return [value]
    return [str(v) for v in value if v]


@dataclass
class Appliance:
    model_number: str            # normalised key, e.g. "AW15V"
    display_model: str           # as printed on the sticker, e.g. "AW-15V"
    brand: str
    appliance_type: str          # geyser | mixer | fan
    manual_file: str             # file name under data/manuals/
    specs: dict = field(default_factory=dict)
    typical_service_cost_inr: list = field(default_factory=lambda: [300, 800])

    @classmethod
    def from_item(cls, item: dict) -> "Appliance":
        return cls(
            model_number=item["model_number"],
            display_model=item.get("display_model", item["model_number"]),
            brand=item.get("brand", ""),
            appliance_type=item.get("appliance_type", ""),
            manual_file=item.get("manual_file", ""),
            specs=item.get("specs", {}),
            typical_service_cost_inr=list(item.get("typical_service_cost_inr", [300, 800])),
        )

    def to_dict(self) -> dict:
        return asdict(self)

    def public(self) -> dict:
        return {"brand": self.brand, "model": self.display_model, "type": self.appliance_type,
                "specs": self.specs, "manual": self.manual_file}


@dataclass
class VisionResult:
    observations: list[str] = field(default_factory=list)
    hazard_cues: list[str] = field(default_factory=list)
    image_quality: str = "none"   # good | poor | none

    @classmethod
    def from_dict(cls, d: dict) -> "VisionResult":
        q = str(d.get("image_quality", "poor")).lower()
        return cls(str_list(d.get("observations")), str_list(d.get("hazard_cues")), q if q in ("good", "poor") else "poor")

    def text(self) -> str:
        return " ".join(self.observations + self.hazard_cues)


@dataclass
class DiagnosisResult:
    likely_fault: str = "Unknown"
    fault_category: str = "unknown"
    confidence: float = 0.0
    involves_electrical_or_gas: bool = False
    summary: str = ""
    fix_steps: list[str] = field(default_factory=list)
    questions: list[str] = field(default_factory=list)
    spare_parts: list[str] = field(default_factory=list)
    repair_vs_replace: str = "inspect"
    repair_vs_replace_note: str = ""

    @classmethod
    def from_dict(cls, d: dict) -> "DiagnosisResult":
        rvr = str(d.get("repair_vs_replace") or "inspect").lower()
        return cls(
            likely_fault=str(d.get("likely_fault") or "Unknown"),
            fault_category=str(d.get("fault_category") or "unknown"),
            confidence=clamp01(d.get("confidence")),
            involves_electrical_or_gas=bool(d.get("involves_electrical_or_gas", False)),
            summary=str(d.get("summary") or ""),
            fix_steps=str_list(d.get("fix_steps")),
            questions=str_list(d.get("missing_info_questions")),
            spare_parts=str_list(d.get("spare_parts")),
            repair_vs_replace=rvr if rvr in ("repair", "replace", "inspect") else "inspect",
            repair_vs_replace_note=str(d.get("repair_vs_replace_note") or ""),
        )


@dataclass
class SafetyResult:
    risk_score: float = 1.0
    risk_category: str = "unknown"
    allow_diy: bool = False
    reasons: list[str] = field(default_factory=list)   # English, for the technician report
    user_reason: str = ""                               # in the user's language
    available: bool = True

    @classmethod
    def from_dict(cls, d: dict) -> "SafetyResult":
        return cls(
            risk_score=clamp01(d.get("risk_score"), default=1.0),
            risk_category=str(d.get("risk_category") or "unknown"),
            allow_diy=bool(d.get("allow_diy", False)),
            reasons=str_list(d.get("reasons")),
            user_reason=str(d.get("user_reason") or ""),
        )


@dataclass
class RuleHit:
    rule_id: str
    reasons: dict          # {"en": ..., "hi": ..., "mr": ...}
    matched: str
    source: str            # symptoms | vision | fault | fix_steps | diagnosis_flag


@dataclass
class Decision:
    decision: str          # allow | needs_info | block
    reason_code: str       # ok | hard_rule | high_risk | low_confidence | safety_unavailable
    reasons: list[str] = field(default_factory=list)   # English


@dataclass
class PipelineResult:
    decision: str
    reason_code: str
    confidence_score: float
    risk_score: float
    likely_fault: str
    summary: str = ""
    fix_steps: list[str] = field(default_factory=list)
    questions: list[str] = field(default_factory=list)
    block_reason: str = ""                      # user-facing, in user's language
    reasons_en: list[str] = field(default_factory=list)
    rule_hits: list[dict] = field(default_factory=list)
    vision_observations: list[str] = field(default_factory=list)
    spare_parts: list[str] = field(default_factory=list)
    repair_vs_replace: str = "inspect"
    repair_vs_replace_note: str = ""
    headline: str = ""
    language: str = "en"

    def to_dict(self) -> dict:
        return asdict(self)
