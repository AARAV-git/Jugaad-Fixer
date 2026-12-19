"""Starts the diagnosis worker Lambda asynchronously (fire-and-forget).

API Gateway REST APIs cut a request off after 29 seconds, but the pipeline makes three sequential
Bedrock calls. So POST /diagnose only validates + stores the photos and hands the job to a worker
Lambda (up to 120 s); the frontend polls GET /sessions/{id} for the result.
"""
from __future__ import annotations

import json

from src import config

_client = None


def client():
    global _client
    if _client is None:
        import boto3
        _client = boto3.client("lambda", region_name=config.AWS_REGION)
    return _client


def start_diagnosis(payload: dict) -> None:
    if not config.DIAGNOSE_WORKER_FUNCTION:
        raise RuntimeError("DIAGNOSE_WORKER_FUNCTION is not configured")
    client().invoke(FunctionName=config.DIAGNOSE_WORKER_FUNCTION, InvocationType="Event",
                    Payload=json.dumps(payload).encode("utf-8"))
