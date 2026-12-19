from src.safety import rules


def hit_ids(appliance, **texts):
    return {h.rule_id for h in rules.evaluate(appliance, texts)}


def test_gasket_is_not_gas():
    assert hit_ids("mixer", symptoms="mixer jar leaking water from the base, rubber gasket looks old", fault="Worn jar gasket") == set()


def test_electric_shock_blocks():
    assert "mains_electricity" in hit_ids("geyser", symptoms="I get an electric shock when I touch the geyser")


def test_sparking_and_burning():
    ids = hit_ids("geyser", symptoms="sparks near the switch and a burning smell")
    assert {"mains_electricity", "burning_or_smoke"} <= ids


def test_gas_word_and_hindi():
    assert "gas" in hit_ids("geyser", symptoms="there is a smell of gas")
    assert "mains_electricity" in hit_ids("geyser", symptoms="गीजर में करंट आ रहा है")
    assert "gas" in hit_ids("geyser", symptoms="गॅस वास येतो")


def test_pressure_vessel_only_for_geyser():
    assert "pressure_vessel" in hit_ids("geyser", symptoms="the tank is bulging")
    assert "pressure_vessel" not in hit_ids("mixer", symptoms="the tank is bulging")


def test_unsafe_steps_flagged():
    assert rules.check_fix_steps(["Unplug the fan", "Open the housing and reconnect the capacitor wiring"])
    assert not rules.check_fix_steps(["Unplug the mixer", "Unscrew the blade base", "Fit a new gasket"])


def test_risk_floor():
    assert rules.apply_risk_floor("geyser", 0.1) == 0.3
    assert rules.apply_risk_floor("mixer", 0.1) == 0.1


def test_decision_order():
    hit = rules.evaluate("geyser", {"symptoms": "electric shock"})
    assert rules.decide(0.99, 0.0, True, hit).decision == "block"            # rules beat a confident AI
    assert rules.decide(0.2, 0.9, False, []).decision == "block"             # danger beats uncertainty
    assert rules.decide(0.3, 0.1, True, []).decision == "needs_info"
    assert rules.decide(0.9, 0.1, True, []).decision == "allow"
    assert rules.decide(0.9, 0.1, True, [], safety_available=False).reason_code == "safety_unavailable"
    assert rules.decide(0.9, 0.4, True, []).decision == "block"              # threshold is inclusive
