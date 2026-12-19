"""The three demo scenarios, with the LLM agents stubbed so they run offline."""
from src.agents import orchestrator
from src.db import appliances_repo
from src.models.schemas import DiagnosisResult, SafetyResult, VisionResult
from src.services import knowledge_base, textract_service

APPLIANCES = {a.appliance_type: a for a in appliances_repo.load_seed_files()}


def stubs(diagnosis, safety, vision=None):
    return dict(vision_fn=lambda *a: vision or VisionResult(["water pooling at jar base"], [], "good"),
                diagnosis_fn=lambda *a: diagnosis, safety_fn=lambda *a: safety)


def test_safe_fix_mixer():
    d = DiagnosisResult("Worn jar gasket", "seal_gasket", 0.9, False, "The rubber ring is worn.",
                        ["Unplug the mixer", "Unscrew the blade base", "Fit a new gasket"])
    s = SafetyResult(0.1, "mechanical", True, ["No electricity involved"])
    r = orchestrator.run_pipeline(APPLIANCES["mixer"], "jar leaks at the base", [], "en", **stubs(d, s))
    assert r.decision == "allow" and r.fix_steps


def test_low_confidence_asks_for_more():
    d = DiagnosisResult("Unknown", "unknown", 0.3, False, "", [], ["Where exactly does it leak?"])
    s = SafetyResult(0.1, "none", True)
    r = orchestrator.run_pipeline(APPLIANCES["mixer"], "not working properly", [], "en", **stubs(d, s))
    assert r.decision == "needs_info" and r.questions and not r.fix_steps


def test_geyser_electrical_is_blocked_even_if_ai_says_safe():
    d = DiagnosisResult("Cosmetic issue", "other", 0.95, False, "ok", ["Unplug", "Wipe the casing"])
    s = SafetyResult(0.05, "none", True)  # a misled safety model
    r = orchestrator.run_pipeline(APPLIANCES["geyser"], "I get an electric shock and smell burning", [], "hi", **stubs(d, s))
    assert r.decision == "block" and r.reason_code == "hard_rule"
    assert r.fix_steps == [] and r.block_reason and "करंट" in r.block_reason


def test_safety_agent_crash_fails_closed():
    def boom(*a):
        raise RuntimeError("bedrock down")
    d = DiagnosisResult("Worn jar gasket", "seal_gasket", 0.9, False, "ok", ["Unplug the mixer"])
    r = orchestrator.run_pipeline(APPLIANCES["mixer"], "jar leaks", [], "en",
                                  vision_fn=lambda *a: VisionResult(), diagnosis_fn=lambda *a: d, safety_fn=boom)
    assert r.decision == "block" and r.reason_code == "safety_unavailable" and r.fix_steps == []


def test_diagnosis_flag_blocks():
    d = DiagnosisResult("Faulty capacitor", "electrical", 0.9, True, "", [])
    s = SafetyResult(0.2, "none", True)
    assert orchestrator.run_pipeline(APPLIANCES["fan"], "fan is slow", [], "en", **stubs(d, s)).decision == "block"


def test_textract_candidates():
    lines = ["AquaWarm", "Model No: AW-15V", "230V ~ 50Hz", "Serial 12345"]
    assert textract_service.extract_model_candidates(lines)[0] == "AW-15V"
    assert textract_service.extract_model_candidates(["MODEL", "JM-500"])[0] == "JM-500"


def test_normalize_and_seed_files():
    assert appliances_repo.normalize_model("aw-15 v") == "AW15V"
    assert set(APPLIANCES) == {"geyser", "mixer", "fan"}


def test_knowledge_base_finds_gasket_section():
    top = knowledge_base.search(APPLIANCES["mixer"], "jar leaking at the base gasket")[0]
    assert "gasket" in top.lower()
