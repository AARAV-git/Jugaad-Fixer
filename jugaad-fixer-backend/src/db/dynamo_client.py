"""Shared DynamoDB connection plus float/Decimal conversion."""
from __future__ import annotations

from decimal import Decimal

from src import config

_resource = None


def resource():
    global _resource
    if _resource is None:
        import boto3
        _resource = boto3.resource("dynamodb", region_name=config.AWS_REGION)
    return _resource


def table(name: str):
    return resource().Table(name)


def to_dynamo(obj):
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: to_dynamo(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [to_dynamo(v) for v in obj]
    return obj


def from_dynamo(obj):
    if isinstance(obj, Decimal):
        return int(obj) if obj == obj.to_integral_value() else float(obj)
    if isinstance(obj, dict):
        return {k: from_dynamo(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [from_dynamo(v) for v in obj]
    return obj
