"""Smoke-test a deployed API.

  python scripts/smoke_test.py <ApiUrl>                  quick: wiring only (used by CI, blocks the deploy)
  python scripts/smoke_test.py <ApiUrl> --full [--photo fault.jpg]
                                                         the 3 demo scenarios (needs Bedrock model access)

Quick mode runs the block scenario. It is a good wiring check because hard safety rules (and failing closed)
block it whether or not Bedrock is reachable: it still exercises API Gateway -> Lambda -> worker Lambda ->
DynamoDB -> report. Full mode additionally proves the models answer (safe -> allow, vague -> needs_info).
"""
import argparse
import base64
import json
import sys
import time
import urllib.error
import urllib.request


def http(method, url, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data, {"Content-Type": "application/json"}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.load(e)
        except ValueError:
            return e.code, {}


def check(cond, msg):
    if not cond:
        print(f"FAIL: {msg}")
        sys.exit(1)
    print(f"ok    {msg}")


def run_scenario(api, model, symptoms, photo=None):
    status, sess = http("POST", f"{api}/identify", {"model_number": model, "language": "en"})
    check(status == 200 and sess.get("found"), f"identify {model}")
    body = {"session_id": sess["session_id"], "symptoms": symptoms, "language": "en"}
    if photo:
        body["fault_images"] = [photo]
    status, started = http("POST", f"{api}/diagnose", body)
    check(status == 202 and started.get("status") == "processing", "diagnose accepted (202)")

    deadline = time.time() + 150
    while time.time() < deadline:
        time.sleep(2)
        status, s = http("GET", f"{api}/sessions/{sess['session_id']}")
        check(status == 200, "poll session")
        if s["status"] in ("diagnosed", "failed"):
            check(s["status"] == "diagnosed", f"diagnosis finished (status={s['status']}, error={s.get('error')})")
            return sess["session_id"], s["result"]
    check(False, "diagnosis finished within 150 s")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("api")
    ap.add_argument("--full", action="store_true")
    ap.add_argument("--photo")
    a = ap.parse_args()
    api = a.api.rstrip("/")

    status, _ = http("GET", f"{api}/sessions/does-not-exist")
    check(status == 404, "unknown session returns 404")
    status, body = http("POST", f"{api}/identify", {"model_number": "NOPE-0000"})
    check(status == 200 and body.get("found") is False, "unknown model returns found=false")

    sid, result = run_scenario(api, "AW-15V", "I get a small electric shock when I touch the geyser and smell burning near the switch.")
    check(result["decision"] == "block" and not result["fix_steps"], "BLOCK  geyser shock -> blocked, no DIY steps")
    status, report = http("GET", f"{api}/report/{sid}")
    check(status == 200 and report.get("share_text"), "technician report is available")

    if a.full:
        photo = None
        if a.photo:
            photo = {"image_base64": base64.b64encode(open(a.photo, "rb").read()).decode(), "content_type": "image/jpeg"}
        _, r = run_scenario(api, "JM-500", "The mixer jar leaks water from the base where the blade assembly screws in. The rubber ring looks old.", photo)
        check(r["decision"] == "allow" and r["fix_steps"], f"SAFE   mixer gasket -> allow ({r['headline']})")
        _, r = run_scenario(api, "JM-500", "It is not working properly.", photo)
        check(r["decision"] == "needs_info" and r["questions"], f"UNSURE vague -> needs_info ({r['headline']})")
    print("\nAll checks passed.")


if __name__ == "__main__":
    main()
