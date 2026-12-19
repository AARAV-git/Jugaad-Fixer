<p align="center"><img src="docs/icon.png" width="96" alt="Jugaad Fixer"></p>

# Jugaad Fixer - backend

An AI repair guide that **knows when to stop**. Point your phone at a broken geyser, mixer or ceiling fan: the app finds the likely fault, and gives step-by-step fixes *only if a home fix is safe*. If it involves electricity, gas or pressurised hot water, or the AI is unsure, it refuses, explains why, and produces a report for a technician.

Built for the WeMakeDevs x AWS Winter Hacks (build window Dec 17 - Dec 20, 2026 IST). Supports Hindi, Marathi and English.

## How AWS is used

| Service | Role |
|---|---|
| **Strands Agents on Amazon Bedrock** | Three agents: vision, diagnosis, safety (`src/agents/`) |
| **Amazon Textract** | Reads the model-number sticker |
| **Amazon S3** | Stores sticker and fault photos (auto-expire after 7 days) |
| **AWS Lambda + API Gateway** | `/identify`, `/diagnose`, `/sessions/{id}`, `/report/{id}`, plus an async worker Lambda for the agent pipeline |
| **Amazon DynamoDB** | `Appliances` and `Sessions` tables |
| **AWS SAM / CloudFormation** | The whole backend is infrastructure as code (`template.yaml`) |
| **IAM (GitHub OIDC)** | Keyless CI/CD from GitHub Actions |
| Transcribe / Polly | Not wired in (voice is a stretch goal) |

## Architecture

```
React app (CloudFront) --HTTPS--> API Gateway
                                    |-- POST /identify ---------> Lambda: Textract (sticker) + Appliances table
                                    |-- POST /diagnose ---------> Lambda: validate, store photos, return 202 ----+ async invoke
                                    |-- GET  /sessions/{id} ----> Lambda: progress + result (frontend polls)      v
                                    '-- GET  /report/{id} ------> Lambda: technician report            Worker Lambda (up to 150 s)
                                                                          vision -> diagnosis -> safety -> rules
                                                                          Bedrock (Strands) | DynamoDB | S3
```

**Why asynchronous?** API Gateway REST APIs cut a request off after 29 seconds, but a diagnosis makes three sequential model calls. So `POST /diagnose` only validates, stores the photos and starts a worker Lambda, then returns `202` straight away; the app polls `GET /sessions/{id}`. No request can time out, and a slow model never loses a result.

## The safety engine (the main feature)

```
photo + description -> vision agent -> diagnosis agent (confidence) -> safety agent (risk)
                                                   |                         |
                                                   +---- deterministic rules (src/safety/rules.py) ----> decision
```

1. **Separate safety agent.** It never sees the diagnosis agent's confidence or reasoning, only the proposed fault and steps, so it cannot be swayed by them.
2. **Deterministic rules override the AI** (`data/safety_rules.json`): mains electricity, gas, burning/smoke, pressurised geyser parts. A single hit always blocks, in English, Hindi and Marathi, even if every model says "safe". Whole-word matching means "gasket" does not trigger the gas rule.
3. **Order of precedence:** rules > safety agent > confidence. Danger beats uncertainty.
4. **Fails closed.** If the safety review errors out, the answer is *block*, never *allow*. (The deployed smoke test relies on this: the shock scenario blocks even with no model access.)
5. Blocked responses never contain fix steps.

Outcomes: `allow` (steps), `needs_info` (confidence < 0.6, asks questions), `block` (risk >= 0.4 or a rule hit; report generated). Thresholds live in `src/config.py`.

## API

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/identify` | `{image_base64, content_type, language}` or `{model_number, language}` | `{found, session_id, appliance}` (`found:false` + `candidates`, `message` if no match) |
| POST | `/diagnose` | `{session_id, symptoms, language, fault_images: [{image_base64, content_type}]}` | **202** `{session_id, status: "processing"}` |
| GET | `/sessions/{session_id}` | | `{session_id, status, appliance, symptoms, language, result?, error?}` |
| GET | `/report/{session_id}` | | technician report (`share_text` is WhatsApp-ready, cost range is marked as an estimate) |

- `status` is `identified` -> `processing` -> `diagnosed` or `failed`. Poll `/sessions/{id}` every 2-3 s until it is `diagnosed` (usually 10-40 s).
- `result` (when `diagnosed`) = `{decision, headline, confidence_score, risk_score, likely_fault, summary, fix_steps, questions, block_reason, language, report_available}`. Scores are 0-1. `decision` is `allow`, `needs_info` or `block`.
- Sending `/diagnose` again with more symptoms and no new photo re-runs the diagnosis with the **previous photo**; the old result is cleared immediately so a poller never reads a stale answer. A second request while one is running returns the same `202` and does not start a second worker.
- Images: JPEG/PNG/WebP, base64, up to 3.5 MB each, at most 3 (API Gateway caps a request at 10 MB).
- Errors: `{"error": "message"}` with status 400 (bad input), 404 (unknown session or no report) or 500.
- The whole API is throttled (`ThrottleRate` / `ThrottleBurst` parameters) so a stray crawler cannot run up Bedrock costs.

## Deploy with CI/CD (GitHub Actions)

Every push to `main` tests, builds, deploys the SAM stack, seeds the database and smoke-tests the live API. Pull requests only test and build.

**One-time setup (about 10 minutes)**

1. **Enable Bedrock model access** in the AWS console (Bedrock -> Model access) for the model in `DefaultModelId`, in the region you will use. Textract and the default model are both available in `us-east-1`, which is the simplest choice.
2. **Create the deploy role** (GitHub OIDC, no access keys), from your laptop with the AWS CLI configured:
   ```bash
   aws cloudformation deploy --stack-name jugaad-fixer-github-oidc \
     --template-file infra/bootstrap-oidc.yaml --capabilities CAPABILITY_NAMED_IAM \
     --parameter-overrides GitHubOwner=<your-github-username> \
       BackendRepo=<backend-repo-name> FrontendRepo=<frontend-repo-name>
   aws cloudformation describe-stacks --stack-name jugaad-fixer-github-oidc \
     --query "Stacks[0].Outputs[0].OutputValue" --output text      # prints the role ARN
   ```
   If the account already has a GitHub OIDC provider, add `CreateOidcProvider=false`.
3. **In the backend repo** (Settings -> Secrets and variables -> Actions -> *Variables*) add:

   | Variable | Value |
   |---|---|
   | `AWS_DEPLOY_ROLE_ARN` | the role ARN from step 2 (required) |
   | `AWS_REGION` | e.g. `us-east-1` (default if unset) |
   | `BEDROCK_MODEL_ID` | optional, overrides the default model / inference profile |
   | `BEDROCK_REGION` | optional, call Bedrock in a different region than the stack |
   | `ALLOWED_ORIGIN` | optional, the frontend URL once you have it (default `*`) |
   | `BACKEND_STACK_NAME` | optional (default `jugaad-fixer`) |

4. Push to `main`. Watch **Actions -> backend**. The job summary prints the API URL.

If the "real models" smoke step shows a warning, Bedrock access is not enabled yet or the model ID is wrong for that region; fix it in the console and re-run the workflow. The deploy itself is not blocked by it.

## Deploy by hand (no CI)

```bash
sam build
sam deploy --guided --stack-name jugaad-fixer      # note the ApiUrl output
python scripts/seed_db.py --stack jugaad-fixer     # loads the 3 appliances + uploads manuals
python scripts/smoke_test.py <ApiUrl> --full       # the 3 demo scenarios against real models
```

Use `BedrockRegion` to call Bedrock in another region than the stack. Textract needs a supported region (us-east-1 and ap-south-1 both work).

## Local checks (no AWS needed)

```bash
pip install -r requirements-dev.txt
pytest
```

33 tests: the safety rules, the three demo scenarios (agents stubbed), and the real handlers end to end on mocked DynamoDB and S3 (identify -> 202 -> poll -> report, double submit, worker failure, stale-result clearing).

## Demo scenarios

1. **Safe** - mixer `JM-500`, "jar leaks at the base, rubber ring looks old" -> `allow` with gasket-replacement steps.
2. **Unsure** - blurry photo or "it is not working properly" -> `needs_info`, asks for a clearer photo and details.
3. **Blocked** - geyser `AW-15V`, "electric shock / burning smell" -> `block`, reason in the user's language, technician report.

The sample model numbers (`AW-15V`, `JM-500`, `AK-1200`) are demo data in `data/appliances/`. For the demo video, print or write a sticker with one of these model numbers, or edit the JSON files and re-run the seed script.

## Project layout

```
src/handlers/   Lambda entry points: identify_appliance, diagnose (202), diagnose_worker (async), get_session, get_report
src/agents/     orchestrator, vision / diagnosis / safety agents, prompts/
src/safety/     rules.py (deterministic rules, decision logic)
src/services/   bedrock_client, textract, s3, worker (async invoke), knowledge_base, language, report
src/db/         dynamo_client, appliances_repo, sessions_repo
src/models/     schemas.py
data/           appliances/, manuals/, safety_rules.json
scripts/        seed_db.py, smoke_test.py
tests/          safety rules, demo scenarios, end-to-end handler tests (moto)
infra/          bootstrap-oidc.yaml (one-time GitHub OIDC deploy role)
.github/        workflows/backend.yml (CI/CD)
template.yaml   SAM: Lambdas, API Gateway, DynamoDB tables, S3 bucket
```

## Data model

- **Appliances** (key `model_number`, normalised e.g. `AW15V`): brand, type, specs, manual file, rough service-cost range.
- **Sessions** (key `session_id`, 7-day TTL): appliance, status, symptoms, photo keys, diagnosis, confidence and risk scores, decision, `result` (what the app shows), language, and the technician report.

## Known limits

- Manual search is keyword-based over 3 bundled manuals, enough for the hackathon scope.
- The deploy role uses `AdministratorAccess` for speed; narrow it after the event.
- Not a substitute for a licensed technician: the app is deliberately conservative.
