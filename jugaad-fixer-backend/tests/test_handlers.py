"""End-to-end handler tests against mocked AWS (moto): identify -> diagnose (async) -> poll -> report.

The LLM agents are stubbed, everything else (handlers, DynamoDB, S3, rules, report) is the real code.
"""
import base64
import json

import boto3
import pytest
from moto import mock_aws

from src import config
from src.agents import orchestrator
from src.db import appliances_repo, dynamo_client
from src.handlers import diagnose, diagnose_worker, get_report, get_session, identify_appliance
from src.models.schemas import DiagnosisResult, SafetyResult, VisionResult
from src.services import s3_service, worker_service

REGION = "us-east-1"
PHOTO = {"image_base64": base64.b64encode(b"\xff\xd8\xff\xe0fake-jpeg-bytes").decode(), "content_type": "image/jpeg"}
REAL_PIPELINE = orchestrator.run_pipeline

SCENARIOS = {
    "safe": (DiagnosisResult("Worn jar gasket", "seal_gasket", 0.9, False, "The rubber ring is worn.", ["Unplug", "Replace ring"]),
             SafetyResult(0.1, "mechanical", True, ["No electricity involved"])),
    "unsure": (DiagnosisResult("Unknown", "unknown", 0.3, False, "", [], ["Where exactly does it leak?"]),
               SafetyResult(0.1, "none", True)),
    # the safety model is "fooled" here on purpose: the hard rules must still block
    "shock": (DiagnosisResult("Cosmetic issue", "other", 0.95, False, "ok", ["Wipe the casing"]),
              SafetyResult(0.05, "none", True)),
}


@pytest.fixture
def aws(monkeypatch):
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "test")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "test")
    monkeypatch.setenv("AWS_DEFAULT_REGION", REGION)
    with mock_aws():
        for name, value in dict(AWS_REGION=REGION, APPLIANCES_TABLE="appliances", SESSIONS_TABLE="sessions",
                                UPLOADS_BUCKET="uploads", DIAGNOSE_WORKER_FUNCTION="worker").items():
            monkeypatch.setattr(config, name, value)
        monkeypatch.setattr(dynamo_client, "_resource", None)
        monkeypatch.setattr(s3_service, "_client", None)

        ddb = boto3.resource("dynamodb", region_name=REGION)
        ddb.create_table(TableName="appliances", BillingMode="PAY_PER_REQUEST",
                         AttributeDefinitions=[{"AttributeName": "model_number", "AttributeType": "S"}],
                         KeySchema=[{"AttributeName": "model_number", "KeyType": "HASH"}])
        ddb.create_table(TableName="sessions", BillingMode="PAY_PER_REQUEST",
                         AttributeDefinitions=[{"AttributeName": "session_id", "AttributeType": "S"}],
                         KeySchema=[{"AttributeName": "session_id", "KeyType": "HASH"}])
        boto3.client("s3", region_name=REGION).create_bucket(Bucket="uploads")
        for a in appliances_repo.load_seed_files():
            appliances_repo.put(a)
        yield


@pytest.fixture
def scenario(monkeypatch):
    """Stub the three agents; tests pick the outcome with scenario('safe'|'unsure'|'shock')."""
    chosen = {"name": "safe"}

    def fake_pipeline(appliance, symptoms, images, language="en"):
        d, s = SCENARIOS[chosen["name"]]
        return REAL_PIPELINE(appliance, symptoms, images, language,
                             vision_fn=lambda *a: VisionResult(["water at jar base"], [], "good"),
                             diagnosis_fn=lambda *a: d, safety_fn=lambda *a: s)

    monkeypatch.setattr(diagnose_worker.orchestrator, "run_pipeline", fake_pipeline)
    return lambda name: chosen.update(name=name)


@pytest.fixture
def invocations(monkeypatch):
    """Records worker invocations. Tests run the worker by hand to control timing."""
    calls = []
    monkeypatch.setattr(worker_service, "start_diagnosis", lambda payload: calls.append(payload))
    return calls


def ev(body=None, session_id=None, method="POST"):
    return {"httpMethod": method, "body": json.dumps(body) if body is not None else None,
            "pathParameters": {"session_id": session_id} if session_id else None}


def call(module, *args, **kwargs):
    res = module.lambda_handler(ev(*args, **kwargs), None)
    return res["statusCode"], json.loads(res["body"]), res["headers"]


def identify(model="JM-500", language="en"):
    status, body, _ = call(identify_appliance, {"model_number": model, "language": language})
    assert status == 200 and body["found"]
    return body["session_id"]


def run_worker(calls):
    for payload in calls:
        diagnose_worker.lambda_handler(payload, None)


# ---------------------------------------------------------------- identify
def test_identify_by_model_number(aws):
    status, body, headers = call(identify_appliance, {"model_number": "jm 500", "language": "en"})
    assert status == 200 and body["found"] and body["appliance"]["brand"] == "JugaadMix"
    assert headers["Access-Control-Allow-Origin"] == "*"


def test_identify_unknown_model_is_found_false_not_an_error(aws):
    status, body, _ = call(identify_appliance, {"model_number": "NOPE-9999", "language": "hi"})
    assert status == 200 and body["found"] is False and body["message"]


def test_identify_needs_input(aws):
    assert call(identify_appliance, {})[0] == 400


def test_identify_sticker_textract_failure_returns_found_false(aws, monkeypatch):
    def boom(_data):
        raise RuntimeError("textract unavailable")
    monkeypatch.setattr(identify_appliance.textract_service, "extract_lines", boom)
    status, body, _ = call(identify_appliance, {**PHOTO, "language": "en"})
    assert status == 200 and body["found"] is False and body["candidates"] == [] and body["message"]


def test_identify_sticker_no_candidates_returns_found_false(aws, monkeypatch):
    monkeypatch.setattr(identify_appliance.textract_service, "extract_lines", lambda _data: ["Made in India"])
    status, body, _ = call(identify_appliance, {**PHOTO, "language": "hi"})
    assert status == 200 and body["found"] is False and body["candidates"] == [] and body["message"]


def test_identify_sticker_matches_model_from_textract(aws, monkeypatch):
    monkeypatch.setattr(identify_appliance.textract_service, "extract_lines",
                        lambda _data: ["JugaadMix", "Model No: JM-500"])
    status, body, _ = call(identify_appliance, {**PHOTO, "language": "en"})
    assert status == 200 and body["found"] is True and body["appliance"]["model"] == "JM-500"


# ---------------------------------------------------------------- async diagnose
def test_diagnose_returns_202_then_polling_gets_the_result(aws, scenario, invocations):
    sid = identify()
    status, body, _ = call(diagnose, {"session_id": sid, "symptoms": "jar leaks at the base", "language": "en",
                                      "fault_images": [PHOTO]})
    assert status == 202 and body == {"session_id": sid, "status": "processing"}
    assert invocations == [{"session_id": sid}]

    status, body, _ = call(get_session, session_id=sid, method="GET")
    assert status == 200 and body["status"] == "processing" and "result" not in body

    run_worker(invocations)
    status, body, _ = call(get_session, session_id=sid, method="GET")
    assert body["status"] == "diagnosed"
    r = body["result"]
    assert r["decision"] == "allow" and r["fix_steps"] and r["report_available"] is False
    assert body["appliance"]["model"] == "JM-500" and body["symptoms"] == "jar leaks at the base"


def test_photo_is_stored_and_reaches_the_pipeline(aws, scenario, invocations, monkeypatch):
    seen = {}
    real = diagnose_worker.orchestrator.run_pipeline
    monkeypatch.setattr(diagnose_worker.orchestrator, "run_pipeline",
                        lambda a, s, images, l="en": (seen.setdefault("images", images), real(a, s, images, l))[1])
    sid = identify()
    call(diagnose, {"session_id": sid, "symptoms": "leaks", "fault_images": [PHOTO]})
    keys = boto3.client("s3", region_name=REGION).list_objects_v2(Bucket="uploads", Prefix=f"sessions/{sid}/")["Contents"]
    assert [k["Key"] for k in keys] == [f"sessions/{sid}/fault-1.jpg"]
    run_worker(invocations)
    assert seen["images"][0][1] == "image/jpeg" and seen["images"][0][0].startswith(b"\xff\xd8\xff")


def test_unsure_asks_for_more_info(aws, scenario, invocations):
    scenario("unsure")
    sid = identify()
    call(diagnose, {"session_id": sid, "symptoms": "not working properly"})
    run_worker(invocations)
    r = call(get_session, session_id=sid, method="GET")[1]["result"]
    assert r["decision"] == "needs_info" and r["questions"] and r["fix_steps"] == []


def test_block_creates_report_even_if_ai_says_safe(aws, scenario, invocations):
    scenario("shock")
    sid = identify("AW-15V", "hi")
    call(diagnose, {"session_id": sid, "symptoms": "I get an electric shock and smell burning", "language": "hi"})
    run_worker(invocations)

    r = call(get_session, session_id=sid, method="GET")[1]["result"]
    assert r["decision"] == "block" and r["fix_steps"] == [] and r["report_available"] is True and r["block_reason"]

    status, report, _ = call(get_report, session_id=sid, method="GET")
    assert status == 200 and report["decision"] == "block" and report["why_escalated"]
    assert "Jugaad Fixer" in report["share_text"] and report["cost_estimate"]["is_estimate"] is True


def test_report_404_when_session_was_not_escalated(aws, scenario, invocations):
    sid = identify()
    call(diagnose, {"session_id": sid, "symptoms": "jar leaks"})
    run_worker(invocations)
    assert call(get_report, session_id=sid, method="GET")[0] == 404


def test_double_submit_while_processing_does_not_start_a_second_worker(aws, scenario, invocations):
    sid = identify()
    body = {"session_id": sid, "symptoms": "jar leaks"}
    assert call(diagnose, body)[0] == 202
    assert call(diagnose, body)[0] == 202
    assert len(invocations) == 1


def test_worker_failure_marks_session_failed(aws, scenario, invocations, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("dynamodb exploded")
    monkeypatch.setattr(diagnose_worker.orchestrator, "run_pipeline", boom)
    sid = identify()
    call(diagnose, {"session_id": sid, "symptoms": "jar leaks"})
    run_worker(invocations)
    body = call(get_session, session_id=sid, method="GET")[1]
    assert body["status"] == "failed" and body["error"] and "result" not in body


def test_could_not_start_worker_marks_failed_and_returns_500(aws, monkeypatch):
    def nope(payload):
        raise RuntimeError("AccessDenied")
    monkeypatch.setattr(worker_service, "start_diagnosis", nope)
    sid = identify()
    status, _, _ = call(diagnose, {"session_id": sid, "symptoms": "jar leaks"})
    assert status == 500
    assert call(get_session, session_id=sid, method="GET")[1]["status"] == "failed"


def test_add_more_details_clears_the_old_result_and_reuses_the_photo(aws, scenario, invocations):
    scenario("unsure")
    sid = identify()
    call(diagnose, {"session_id": sid, "symptoms": "not working", "fault_images": [PHOTO]})
    run_worker(invocations)
    invocations.clear()
    assert call(get_session, session_id=sid, method="GET")[1]["result"]["decision"] == "needs_info"

    scenario("safe")
    status, _, _ = call(diagnose, {"session_id": sid, "symptoms": "not working. The jar leaks at the base."})
    assert status == 202
    during = call(get_session, session_id=sid, method="GET")[1]
    assert during["status"] == "processing" and "result" not in during      # no stale answer for the poller

    run_worker(invocations)
    after = call(get_session, session_id=sid, method="GET")[1]
    assert after["result"]["decision"] == "allow"
    keys = boto3.client("s3", region_name=REGION).list_objects_v2(Bucket="uploads", Prefix=f"sessions/{sid}/")["Contents"]
    assert len(keys) == 1                                                    # photo kept, not duplicated


# ---------------------------------------------------------------- validation + CORS
@pytest.mark.parametrize("body,expected", [
    ({}, 400),                                                               # no session_id
    ({"session_id": "does-not-exist", "symptoms": "x"}, 404),
])
def test_diagnose_rejects_bad_requests(aws, body, expected):
    assert call(diagnose, body)[0] == expected


def test_diagnose_needs_symptoms_or_photo(aws):
    sid = identify()
    assert call(diagnose, {"session_id": sid})[0] == 400


def test_diagnose_rejects_bad_image_type_and_too_many_photos(aws):
    sid = identify()
    assert call(diagnose, {"session_id": sid, "fault_images": [{"image_base64": PHOTO["image_base64"], "content_type": "image/gif"}]})[0] == 400
    assert call(diagnose, {"session_id": sid, "symptoms": "x", "fault_images": [PHOTO] * (config.MAX_FAULT_IMAGES + 1)})[0] == 400


def test_get_session_404_and_options_preflight(aws):
    assert call(get_session, session_id="nope", method="GET")[0] == 404
    res = get_session.lambda_handler({"httpMethod": "OPTIONS"}, None)
    assert res["statusCode"] == 200 and "x-api-key" in res["headers"]["Access-Control-Allow-Headers"]
