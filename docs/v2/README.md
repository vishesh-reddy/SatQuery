# SatQuery 2.0 · Developer guide

**Phase 3** — [Run the imagery workspace, learn its controls and test the frontend](WORKSPACE.md).

[Product scope, research plan and backlog](PRODUCT.md) · [API code](../../satquery/api.py) · [Storage](../../infrastructure/001_initial.sql)

This branch adds a local, single-analyst FastAPI service alongside the original
Flask application. Neither the original interface nor its port 5000 has changed.
The repository root README describes v1. Use the commands below from the repository root for v2.

## Run the stack

With Docker Compose installed and Docker running, no API keys are needed to inspect files.

```sh
docker compose up --build --wait api
```

Open [interactive API docs](http://127.0.0.1:8000/docs). Expand
**POST /api/v2/inspect**, choose **Try it out**, select one JPEG, PNG or WebP and
execute. Width and height reflect display orientation. The digest identifies
the original bytes. The decoder checks content, not filenames.

```sh
curl -F "image=@scene.png" http://127.0.0.1:8000/api/v2/inspect
docker compose down
```

On Windows use curl.exe. The dedicated database volume persists across restarts.
The SQL initializer runs on a fresh volume. No database port is published.
This is a loopback-only development stack with a local default password.
Keep it private. It has no authentication, quotas or automatic deletion of
stored text. For a custom local password set SATQUERY_DB_PASSWORD to a long
URL-safe alphanumeric value before first startup.

## Python-only development

Install uv and use Python 3.12–3.14. The lockfile is separate from v1 requirements.

```sh
uv sync --frozen
uv run --frozen uvicorn satquery.api:app --reload
```

Health, inspection and docs work without a database. For persistence, point
SATQUERY_DATABASE_URL at a dedicated PostGIS database initialized with
infrastructure/001_initial.sql. Run the following checks from a second terminal.

```sh
uv run --frozen ruff check satquery tests
uv run --frozen ruff format --check satquery tests
uv run --frozen pytest -q
docker compose -p satquery-v2-test run --rm --build test
docker compose -p satquery-v2-test down
```

The offline suite skips the database case. The test profile writes synthetic
records, so use a separate disposable project name as above. Tests replace the
vision call and clear credentials. They do not measure scientific accuracy.

## Hosted inference is opt-in

Compose reads the following environment variables. Leave them unset for local-only use.
Use shell variables or an ignored local .env. Never put keys in source control.

| Compose variable | Direct Python variable | Effect |
| --- | --- | --- |
| SATQUERY_GROQ_KEY | GROQ_API_KEY | Enables hosted vision analysis |
| SATQUERY_HINDSIGHT_KEY | HINDSIGHT_API_KEY | Enables feedback recall and submission |
| SATQUERY_BANK | SATQUERY_BANK | Dedicated Hindsight bank, default satquery-v2 |
| SATQUERY_MEMORY_URL | HINDSIGHT_BASE_URL | Override the hosted Hindsight endpoint |
| SATQUERY_PORT | uvicorn --port | Default 8000 |

Pre-provision a separate Hindsight bank when enabling memory. Restart Compose
after changing configuration. The v1 memory bank is not shared by default.
The service reports configuration, not verified provider connectivity.
Do not upload sensitive or unlicensed material. An enabled vision request sends a
resized RGB preview, question and retrieved feedback to Groq. Memory queries send
question text to Hindsight. Feedback writes include question, image digest and
correction. Analyse only non-sensitive samples in this local prototype.

## Data flow and architectural decisions

```mermaid
flowchart LR
  UI[Browser or client] --> API[FastAPI /api/v2]
  API --> Decode[Decode and validate one raster]
  Decode --> Inspect[Local metadata response]
  Decode --> Run[Analysis service]
  Run -->|Optional question retrieval| H[Hindsight v2]
  Run -->|JPEG preview and context| V[Groq via shared vision.py]
  V --> Run
  Run --> DB[(PostgreSQL and PostGIS)]
  API -->|Correction by analysis ID| DB
  API -->|Optional feedback after DB write| H
```

- A modular Python service keeps a single request easy to trace. Defer job queues
  until long-running raster work needs asynchronous progress and cancellation.
- Image files are transient. Uploads may spool to temporary storage. The preview
  is deleted on success and provider failure. Postgres retains IDs, timestamps,
  metadata, hash, question, answer, model, memory status and corrections.
  Footprints remain null until a georeferenced source is available.
- The v1 vision prompt is shared without importing Flask. Analysis is qualitative.
  The preview is limited to 1536 pixels on its long edge and can lose detail.
  Scores and locations mentioned in model text are not verified measurements.
- Only corrections enter memory, not prior generated answers. Retrieval remains
  question-based. Feedback needs spatial filtering and review before wider use.
  A failed memory write never rolls back a local correction. No automatic retry.
- A vision failure returns 502. A storage failure returns 503. If storage fails
  after inference, resubmitting may incur a second provider charge.

## Frontend contract

Use [OpenAPI JSON](http://127.0.0.1:8000/openapi.json) as the client contract.
Proxy the API through the frontend development server on the same origin.

| Method and route | Request | Expected result |
| --- | --- | --- |
| GET /health | None | Process alive |
| GET /ready | None | Storage ready and configuration flags, or 503 |
| POST /api/v2/inspect | Multipart image | Format, dimensions, size_bytes, sha256 |
| POST /api/v2/analyses | Multipart image and question (1–1000 chars) | 201 with analysis UUID, metadata, answer and memory status |
| GET /api/v2/analyses/{id} | UUID | Saved analysis or 404 |
| POST /api/v2/analyses/{id}/corrections | JSON e.g. {"text":"Permanent reservoir"} | 201 with correction UUID and memory_saved |

Show local inspection first and require an explicit analysis action before upload
to providers. Keep the returned ID for review. If memory_saved is false, show
"Saved locally" rather than retrying. Require Content-Length on POST (411).
Image limit is 20 MiB and 16 megapixels (413). Unsupported content returns 415.
Missing fields, extra files and blank text return 422. Show API errors inline.
Do not offer TIFF, multi-image comparison, coordinates or live model metrics yet.
