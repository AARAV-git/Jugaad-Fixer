"""Central settings. Everything can be overridden with environment variables (set in template.yaml)."""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
MANUALS_DIR = DATA_DIR / "manuals"
APPLIANCES_DIR = DATA_DIR / "appliances"
SAFETY_RULES_FILE = DATA_DIR / "safety_rules.json"

# --- AWS resources ---
AWS_REGION = os.environ.get("AWS_REGION", os.environ.get("AWS_DEFAULT_REGION", "us-east-1"))
APPLIANCES_TABLE = os.environ.get("APPLIANCES_TABLE", "jugaad-appliances")
SESSIONS_TABLE = os.environ.get("SESSIONS_TABLE", "jugaad-sessions")
UPLOADS_BUCKET = os.environ.get("UPLOADS_BUCKET", "")
DIAGNOSE_WORKER_FUNCTION = os.environ.get("DIAGNOSE_WORKER_FUNCTION", "")  # async worker Lambda (set by template.yaml)
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "*")                      # CORS origin for Lambda responses

# --- Bedrock models (check model access is enabled in the Bedrock console) ---
BEDROCK_REGION = os.environ.get("BEDROCK_REGION", AWS_REGION)
DEFAULT_MODEL_ID = os.environ.get("DEFAULT_MODEL_ID", "us.anthropic.claude-sonnet-4-5-20250929-v1:0")
VISION_MODEL_ID = os.environ.get("VISION_MODEL_ID", DEFAULT_MODEL_ID)
DIAGNOSIS_MODEL_ID = os.environ.get("DIAGNOSIS_MODEL_ID", DEFAULT_MODEL_ID)
SAFETY_MODEL_ID = os.environ.get("SAFETY_MODEL_ID", DEFAULT_MODEL_ID)

# --- Safety thresholds ---
MIN_CONFIDENCE = float(os.environ.get("MIN_CONFIDENCE", "0.6"))  # below this: ask for more info
MAX_RISK = float(os.environ.get("MAX_RISK", "0.4"))              # at/above this: block DIY

# --- Languages ---
SUPPORTED_LANGUAGES = ("en", "hi", "mr")
DEFAULT_LANGUAGE = "en"

# --- Limits ---
MAX_IMAGE_BYTES = int(os.environ.get("MAX_IMAGE_BYTES", str(3_500_000)))  # Bedrock per-image limit is ~3.75 MB
MAX_FAULT_IMAGES = 3
SESSION_TTL_DAYS = 7
PROCESSING_STALE_SECONDS = 180  # a "processing" session older than this may be re-submitted
