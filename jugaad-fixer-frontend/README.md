<p align="center"><img src="public/icon-192.png" width="96" alt="Jugaad Fixer"></p>

# Jugaad Fixer - frontend

React + Vite + TypeScript, mobile-first. Deployed by GitHub Actions to a private S3 bucket behind CloudFront (HTTPS is required for the phone camera), talking to the SAM backend through API Gateway.

## Run locally

```bash
npm install
cp .env.example .env      # set VITE_API_BASE_URL to the backend's ApiUrl, or VITE_USE_MOCK=true
npm run dev               # open the Network URL on your phone to test the camera
```

With `VITE_USE_MOCK=true` the whole flow runs on built-in fake data that uses the **real wire format** (try the symptom "sparks and burning smell" for the blocked case, or a very short text for "need more info").

## Deploy with CI/CD (GitHub Actions)

Every push to `main` typechecks, tests, **checks the API contract against the live backend**, deploys the hosting stack, uploads the build and invalidates CloudFront. Pull requests only test and build.

**Order matters: deploy the backend repo first.** The frontend workflow reads the API URL from the backend's CloudFormation stack, so there is no environment variable to copy by hand.

1. Do the backend repo's one-time setup (Bedrock access + the `bootstrap-oidc.yaml` deploy role).
2. In **this** repo add the Actions variable (Settings -> Secrets and variables -> Actions -> Variables):

   | Variable | Value |
   |---|---|
   | `AWS_DEPLOY_ROLE_ARN` | the same role ARN as the backend repo (required) |
   | `AWS_REGION` | the same region as the backend (default `us-east-1`) |
   | `BACKEND_STACK_NAME` | optional, default `jugaad-fixer` |
   | `HOSTING_STACK_NAME` | optional, default `jugaad-fixer-web` |

3. Push to `main`. When **Actions -> frontend** is green, the job summary shows the site URL (`https://dxxxx.cloudfront.net`). The first run takes about 5 to 10 minutes because CloudFront has to be created.
4. Optional lock-down: set the backend repo variable `ALLOWED_ORIGIN` to that URL and re-run its workflow, so only your site can call the API from a browser.

What the pipeline does, in order: `npm ci` -> typecheck -> unit tests -> **contract test** (this repo's real API client against the deployed backend: identify, diagnose with a photo, polling, report) -> `infra/hosting.yaml` -> build with the API URL baked in -> upload (hashed assets first, `index.html` last with `no-cache`) -> CloudFront invalidation -> check that the site and a deep link (`/report/...`) are served.

**Alternative: AWS Amplify Hosting.** `amplify.yml` is still in the repo. Connect the repo in the Amplify console, set `VITE_API_BASE_URL`, and add a rewrite rule `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|ttf|map|json|webmanifest)$)([^.]+$)/>` -> `/index.html` (200) so refreshes on `/result` don't 404. Use one hosting path or the other, not both.

## Environment variables (local development)

| Variable | Meaning |
|---|---|
| `VITE_API_BASE_URL` | API Gateway URL (`ApiUrl` output of the backend stack), no trailing slash |
| `VITE_API_KEY` | Optional API key, sent as `x-api-key` (the default backend does not need one) |
| `VITE_USE_MOCK` | `true` = fake backend for UI work |

## How it connects to the backend

| Endpoint | Frontend code |
|---|---|
| `POST /identify` (sticker photo as base64, or `model_number`) | `api/appliance.ts`, used by `IdentifyPage` |
| `POST /diagnose` (symptoms + optional photo) returns **202** | `api/diagnose.ts`, used by `DiagnosePage` |
| `GET /sessions/{id}` (polled until `diagnosed` / `failed`; also restores state after a refresh) | `api/session.ts`, `api/diagnose.ts`, `context/SessionContext.tsx` |
| `GET /report/{id}` (only for blocked sessions) | `api/report.ts`, used by `ReportPage` |

- **Photos** are resized in the browser (`utils/image.ts`, about 300 KB) and sent as base64 in the request body. The backend stores them in S3.
- **No timeouts:** the agents run in a worker Lambda, `POST /diagnose` answers immediately, and `diagnose()` polls every 2.5 s for up to 170 s. Leaving the page cancels the polling. Retrying is safe: the backend never starts a second worker for a running session.
- **One translation layer:** `api/adapters.ts` turns the wire format (snake_case, scores 0-1, `needs_info`) into what the screens use (camelCase, 0-100, `need_more_info`). An unknown decision is displayed as **block**, never as allow.
- **Errors** are handled once in `api/client.ts`: our Lambdas' `{"error": "..."}`, API Gateway's `{"message": "..."}` (throttling 429, size 413) and the old `{error: {code, message}}` all become an `ApiError` with a code that selects translated text in `i18n/`.
- The technician report screen shows the backend's WhatsApp-ready share text, the labelled cost estimate, photo observations and the photos.

## Tests

```bash
npm test                                   # 23 tests: adapters, error parsing, and the full flow on the mock
INTEGRATION_API_URL=https://.../prod npm run test:integration    # this repo's client against a real backend
```

## Folder map

`pages/` one screen per step · `components/` reusable pieces · `api/` backend calls, adapters, mock · `hooks/` session and photo ·
`context/` session state (survives refresh) · `i18n/` English, Hindi, Marathi UI text · `utils/image.ts` photo resizing ·
`infra/hosting.yaml` S3 + CloudFront · `.github/workflows/frontend.yml` CI/CD.

## Icons and theme

`public/` holds `favicon.ico`, `favicon-16/32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png` and `manifest.webmanifest`. The browser theme color is `#0F766E`. Colors are CSS variables at the top of `src/styles/global.css`.

## Test on a real phone early

Camera access (`capture="environment"`) behaves differently across mobile browsers. Open the CloudFront URL on a phone, take both photos, and run all 3 demo scenarios (safe fix, low confidence, blocked) before recording.
