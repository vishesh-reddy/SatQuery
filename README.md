# SatQuery AI

## 2.0 imagery workspace

From this branch, run `docker compose up -d --build --wait web` and open
[the workspace](http://127.0.0.1:3000). Try a NASA sample or inspect a JPEG,
PNG or WebP locally. Hosted interpretation requires a server-side Groq key.

[Frontend walkthrough and tests](docs/v2/WORKSPACE.md) · [FastAPI and PostGIS guide](docs/v2/README.md) · [Research plan](docs/v2/PRODUCT.md)

## Original Flask prototype

SatQuery AI is an interactive satellite-imagery analysis prototype combining a vision-language model with persistent Hindsight memory.

## Current prototype

- Natural-language satellite image analysis
- Groq vision-language analysis
- Hindsight memory and analyst corrections
- Flask backend
- Browser-based frontend

## Run locally

1. Create a Python virtual environment.
2. Install dependencies:

```bash
pip install -r backend/requirements.txt
```

3. Create `.env` from `.env.example` and add your API keys.
4. Start the backend:

```bash
python backend/app.py
```

Never commit real API keys or uploaded imagery.
