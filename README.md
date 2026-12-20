<p align="center">
  <img src="jugaad-fixer-backend/docs/icon.png" width="120" alt="Jugaad Fixer logo">
</p>

<h1 align="center">Jugaad Fixer</h1>

<p align="center">
  <b>An AI repair guide that knows when to stop.</b><br>
  Photograph a broken home appliance. Get safe fix steps, or a firm "call a technician" and the reason why.
</p>

<p align="center">
  <img alt="Built on AWS" src="https://img.shields.io/badge/built%20on-AWS-FF9900?logo=amazonaws&logoColor=white">
  <img alt="Amazon Bedrock" src="https://img.shields.io/badge/Amazon-Bedrock-0F766E">
  <img alt="Strands Agents" src="https://img.shields.io/badge/Strands-Agents-F59E0B">
  <img alt="Serverless" src="https://img.shields.io/badge/serverless-SAM-4B5563">
  <img alt="CI/CD" src="https://img.shields.io/badge/CI%2FCD-GitHub%20Actions%20%2B%20OIDC-2088FF?logo=githubactions&logoColor=white">
  <img alt="Languages" src="https://img.shields.io/badge/English%20·%20हिन्दी%20·%20मराठी-8B5CF6">
</p>

<p align="center">
  <b>Team Code Raiders</b> &nbsp;·&nbsp; WeMakeDevs × AWS Winter Hacks (Bharat Builds Tour)
</p>

<p align="center">
  <a href="https://d1o4iqs9620wfi.cloudfront.net"><b>🌐 Live app</b></a> &nbsp;·&nbsp;
  <a href="https://f01r5ontyh.execute-api.ap-southeast-2.amazonaws.com/prod"><b>🔌 Live API</b></a> &nbsp;·&nbsp;
  <a href="https://www.youtube.com/watch?v=bXjtgD5EQas"><b>🎬 Demo video (under 3 min)</b></a> &nbsp;·&nbsp;
  <a href="#-how-to-try-it-in-60-seconds"><b>⚡ Try it in 60 seconds</b></a>
</p>

---

## 🧭 For judges: the 30-second version

| | |
|---|---|
| **The problem** | When a geyser leaks or a mixer jar fails, people follow a random video and risk an electric shock or gas leak, or pay a technician they didn't need. Nothing tells them which situation they're in. |
| **Our answer** | One question, answered safely: **can I fix this myself?** Photo and description in, a colour-coded verdict out: ✅ safe steps, ❓ need more detail, or 🛑 call a professional. |
| **What's different** | Most AI tools are built to give an answer. This one is built to know when **not** to. A separate safety agent plus hard-coded rules for electricity, gas and pressure override the model, and the system **fails closed**. |
| **AWS** | **Strands Agents** on **Amazon Bedrock**, **Amazon Textract**, **Lambda**, **API Gateway**, **DynamoDB**, **S3**, **CloudFront**, deployed with **AWS SAM** and **GitHub Actions + OIDC**. |
| **Who it's for** | Ordinary households in India, in English, Hindi or Marathi, and the technicians who receive a clear report instead of a vague phone call. |

## 📦 Repositories

| Part | What it is | Link |
|---|---|---|
| **Backend** | Agents, safety engine, API, infrastructure as code, CI/CD | [`jugaad-fixer-backend`](https://github.com/AARAV-git/Jugaad-Fixer/tree/main/jugaad-fixer-backend) |
| **Frontend** | Mobile-first React app, S3 + CloudFront, CI/CD | [`jugaad-fixer-frontend`](https://github.com/AARAV-git/Jugaad-Fixer/tree/main/jugaad-fixer-frontend) |

Each repo has its own detailed README. This page is the overview.

## ⚡ How to try it in 60 seconds

Open the [live app](https://d1o4iqs9620wfi.cloudfront.net) on your phone or browser. Tap **Start**, upload a photo of the device/sticker (or type a model like `JM-500`, `AK-1200`, `AW-15V`), and try these three scenarios:

| Scenario | Device | Say this | You should see |
|---|---|---|---|
| ✅ **Safe** | **Mixer** (`JM-500` or photo) | *"The jar leaks at the base and the rubber ring looks old."* | Green verdict with gasket-replacement steps & spare parts |
| ❓ **Unsure** | **Headphones** (photo) | *"It is not working properly."* | Amber verdict asking targeted follow-up questions |
| 🛑 **Blocked** | **Ceiling Fan** (`AK-1200` or photo) | *"The fan is making a burning smell and sparks near the regulator."* | Red verdict, **no repair steps**, reason in your language, technician report |

You can photograph a model sticker, QR code, or the device itself (Textract OCR + Amazon Bedrock Vision), attach a fault photo or short video clip, speak in English, हिन्दी, or मराठी, and listen to the verdict aloud.

<!--
Add three phone screenshots to docs/screenshots/ and uncomment:

<p align="center">
  <img src="docs/screenshots/safe.png" width="230" alt="Safe to fix">
  <img src="docs/screenshots/unsure.png" width="230" alt="Need more info">
  <img src="docs/screenshots/blocked.png" width="230" alt="Call a professional">
</p>
-->

## 🛡 The safety engine (the heart of the project)

A language model alone can be talked into giving unsafe advice, so safety is layered and the model never has the final word:

```mermaid
flowchart LR
    A["📸 Photo + description"] --> V["Vision agent"]
    V --> D["Diagnosis agent<br/>(confidence)"]
    D --> S["Safety agent<br/>(risk, independent)"]
    D --> R{{"Hard rules<br/>electricity · gas · burning · pressure"}}
    S --> X{"Decision"}
    R --> X
    X -->|"rule hit, or risk ≥ 0.4"| B["🛑 Block + technician report"]
    X -->|"confidence < 0.6"| N["❓ Need more info"]
    X -->|"safe and confident"| OK["✅ Safe fix steps"]
```

1. **Independent safety agent.** It never sees the diagnosis agent's confidence or reasoning, only the proposed fault and steps, so it can't be swayed by them.
2. **Deterministic rules override the AI.** Mains electricity, gas, burning or smoke, and pressurised geyser parts always block, in English, Hindi and Marathi, even if every model says "safe". Whole-word matching means *"gasket"* doesn't trigger the *gas* rule.
3. **Precedence: rules > safety agent > confidence.** Danger beats uncertainty.
4. **Fails closed.** If the safety review itself errors out (say Bedrock is unreachable), the answer is *block*, never *allow*. Our deployed smoke test relies on this.
5. **Blocked responses never contain fix steps**, and the UI displays any decision it doesn't recognise as *block*.

## 🏗 Architecture

```mermaid
flowchart TB
    U["📱 Phone browser"] -->|HTTPS| CF["Amazon CloudFront"]
    CF --> S3W["S3 (static React app)"]
    U -->|JSON| API["Amazon API Gateway"]
    API --> L1["Lambda: identify<br/>(Textract reads the sticker)"]
    API --> L2["Lambda: diagnose<br/>returns 202 immediately"]
    API --> L3["Lambda: session status"]
    API --> L4["Lambda: technician report"]
    L2 -.->|async invoke| W["Worker Lambda (up to 150 s)<br/>Strands agents on Bedrock"]
    W --> BR["Amazon Bedrock"]
    L1 --> DDB[("DynamoDB<br/>appliances + sessions")]
    L2 --> DDB
    W --> DDB
    L3 --> DDB
    L4 --> DDB
    L1 --> S3P["S3 (photos, auto-expire)"]
    L2 --> S3P
    W --> S3P
```

**Why the worker Lambda?** API Gateway cuts REST requests off at 29 seconds, but a diagnosis makes it three sequential model calls. So `POST /diagnose` only validates and stores the photo, then returns `202`; a worker Lambda runs the agents; the app polls `GET /sessions/{id}`. No request can time out, and double-taps never start a second run.

## ☁️ AWS at a glance

**AWS open source**

| Tool | Use |
|---|---|
| **Strands Agents SDK** | Orchestrates the three agents (vision, diagnosis, safety) on Amazon Bedrock |
| **AWS SAM** | The whole backend (5 Lambdas, API, 2 tables, bucket) is infrastructure as code and deploys with one command |

**AWS services**

| Service | Role in the project |
|---|---|
| **Amazon Bedrock** | The foundation model behind all three agents, including image understanding for the fault photo |
| **Amazon Textract** | Reads the model number off the appliance sticker |
| **AWS Lambda** | Identify, diagnose, async worker, session status, report |
| **Amazon API Gateway** | REST API with stage throttling to cap Bedrock spend, CORS on gateway errors |
| **Amazon DynamoDB** | `Appliances` and `Sessions` tables (sessions expire after 7 days) |
| **Amazon S3** | Photos (auto-deleted after 7 days), bundled manuals, and the static frontend |
| **Amazon CloudFront** | HTTPS delivery and single-page-app routing for the frontend |
| **AWS CloudFormation / IAM** | Provisioning, plus keyless CI/CD through a GitHub OIDC role |
| **Amazon CloudWatch** | Lambda logs and API metrics |

## 🔁 CI/CD

A unified **7-stage GitHub Actions pipeline** ([`ci-cd.yml`](.github/workflows/ci-cd.yml)), authenticated to AWS through **OIDC (no access keys stored anywhere)**:

1. **Validate Data & SAM** → validates appliance/safety JSON and lints `template.yaml`
2. **Test Backend & Safety** → runs `pytest` across handlers, pipeline, and 3-language safety rules
3. **Test & Typecheck Frontend** → runs `tsc --noEmit`, Vitest unit tests, and mock build
4. **Build Backend (SAM)** → packages Python 3.12 Lambda artifacts
5. **Deploy Backend & Seed DB** → deploys SAM stack, seeds DynamoDB/S3, and runs live `smoke_test.py`
6. **Contract Check (Live API)** → runs frontend integration tests against the live API Gateway
7. **Deploy Frontend (S3 + CloudFront)** → deploys hosting stack, syncs `dist/`, invalidates CloudFront, and verifies SPA routing

## ✅ What's built, and what isn't

We'd rather show exactly what runs than claim more.

| | Status |
|---|---|
| Read the model number from a sticker photo (Textract), with a typed fallback | ✅ built |
| Photo + symptom diagnosis with confidence and risk scores | ✅ built |
| Independent safety agent (`temperature=0.0`) + hard rules + appliance risk floors + fail-closed behaviour | ✅ built |
| English, Hindi and Marathi: interface, AI answers, **and voice input/output** (Web Speech API) | ✅ built |
| Technician report: WhatsApp-ready text, photos, cost range labelled as an estimate | ✅ built |
| Async pipeline, polling, refresh-safe sessions | ✅ built |
| Infrastructure as code, 7-stage CI/CD pipeline, 33 backend + 23 frontend tests | ✅ built |
| **Video clip & QR scanning** | ✅ built (client-side video keyframe extraction up to 3 frames + BarcodeDetector QR scan) |
| Any appliance beyond the 3 demo types (geyser, mixer, fan) | ✅ built (3 bundled manuals + custom appliance type/brand fallback for any household appliance) |
| Repair-versus-replace and spare-part identification | ✅ built (likely spare parts to inspect + repair/replace/inspect guidance, clearly non-binding) |

## 🧠 Decisions we made, and why

- **Refusal is a feature, not a failure.** Blocking has four independent trustworthiness layers: an independent **Safety Agent** on Amazon Bedrock (`temperature=0.0`, isolated from the diagnosis agent's reasoning), deterministic **word-boundary rules** (`data/safety_rules.json` in English, Hindi, and Marathi), **appliance risk floors**, and **fail-closed** fallback if Bedrock is unavailable.
- **Rules in code, not in prompts.** A prompt can be argued with. A word-boundary rule list in `data/safety_rules.json` can't, and it's covered by tests in three languages.
- **Async worker instead of a longer timeout.** Raising limits would only hide the 29-second wall. Decoupling the work from the request removes it.
- **Honest estimates.** The cost range in the report is a labelled estimate, never a quote.
- **A contract test in the release path.** The frontend's real API client is tested against the live API before every CloudFront release.

## 🧪 Quality

```bash
# backend: 33 tests, no AWS account needed (agents stubbed, DynamoDB and S3 mocked)
cd jugaad-fixer-backend && pip install -r requirements-dev.txt && pytest

# frontend: 23 tests, then the same client against a real backend
cd jugaad-fixer-frontend && npm ci && npm test
INTEGRATION_API_URL=https://<api-id>.execute-api.<region>.amazonaws.com/prod npm run test:integration
```

The backend tests include the full request lifecycle (identify → `202` → poll → report), a worker failure, a double submit, and the safety rules in English, Hindi and Marathi.

## 🚀 Run your own copy

Full steps are in each repo's README. In short:

1. Enable **Bedrock model access** in the console (Bedrock → Model access). `us-east-1` is the simplest region.
2. Deploy the one-time **GitHub OIDC role**: `infra/bootstrap-oidc.yaml` in the backend repo.
3. Add the `AWS_DEPLOY_ROLE_ARN` variable to both repos.
4. Push the **backend** to `main`, then the **frontend**. The site URL appears in the workflow summary.

Prefer to deploy by hand? `sam build && sam deploy --guided`, then `python scripts/seed_db.py --stack jugaad-fixer`.

## ⚠️ Honest limits

- A deliberately conservative guide, **not** a replacement for a licensed technician.
- Diagnosis quality depends on the model and on photo quality; that is exactly why low confidence asks for more detail instead of guessing.
- The CI deploy role uses `AdministratorAccess` for speed during the hackathon and should be narrowed afterwards. CORS defaults to `*` and can be locked to the site URL with one variable.

## 👥 Team Code Raiders

| Name | Role | Links |
|---|---|---|
| Sunny Pathak | Team Lead, Backend, AWS End-to-End Deployment, Database, Integration | [GitHub](https://github.com/AARAV-git) · [LinkedIn](https://www.linkedin.com/in/sunny-pathak-ba7869318) |
| Saurav Sharma | Frontend & UI/UX Redesign, Bug Fixing (`/identify` OCR fallback), QA & Test Data | [GitHub](https://github.com/SV-Gdev) · [LinkedIn](https://www.linkedin.com/in/saurav-sharma-569097429/) |
| <name> | <e.g. demo video and documentation> | [GitHub](https://github.com/<username>) · [LinkedIn](https://linkedin.com/in/<username>) |

<p align="center"><i>Fix what's safe. Escalate what's not.</i></p>
