import os
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID, uuid4

import psycopg
from fastapi import Depends, FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from . import providers, storage
from .contracts import Analysis, Correction, Inspection, Receipt
from .images import MAX_BYTES, decode

app = FastAPI(title="SatQuery · local analyst API", version="2.0.0-alpha.1")


@app.middleware("http")
async def limit_request(request: Request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isascii() or not length.isdecimal() or len(length) > 18:
            return JSONResponse({"detail": "Content-Length required."}, status_code=411)
        limit = 32 * 1024 if request.url.path.endswith("/corrections") else MAX_BYTES + 65536
        if int(length) > limit:
            return JSONResponse({"detail": "Request too large."}, status_code=413)
    return await call_next(request)


@app.exception_handler(psycopg.Error)
async def database_error(request: Request, exc: psycopg.Error):
    return JSONResponse({"detail": "Storage unavailable."}, status_code=503)


async def single_image(request: Request):
    form = await request.form()
    if len(form.getlist("image")) != 1 or set(form) - {"question", "image"}:
        raise HTTPException(422, "Send one image and no extra files.")


@app.get("/health")
def health():
    return {"status": "alive"}


@app.get("/ready")
def ready():
    storage.check()
    return {
        "storage": "ready",
        "vision_configured": bool(os.getenv("GROQ_API_KEY")),
        "memory_configured": bool(os.getenv("HINDSIGHT_API_KEY")),
    }


@app.post("/api/v2/inspect", dependencies=[Depends(single_image)])
def inspect_image(image: UploadFile) -> Inspection:
    """Decode locally without persistence or external calls."""
    metadata, _ = decode(image)
    return metadata


@app.post("/api/v2/analyses", status_code=201, dependencies=[Depends(single_image)])
def analyze(
    image: UploadFile,
    question: Annotated[str, Form(min_length=1, max_length=1000)],
) -> Analysis:
    """Send a resized preview to Groq. Save the interpretation in PostGIS."""
    question = question.strip()
    if not question or "\x00" in question:
        raise HTTPException(422, "Enter a question.")
    metadata, preview = decode(image)
    if not os.getenv("GROQ_API_KEY"):
        raise HTTPException(503, "Vision is disabled. Use /api/v2/inspect for local checks.")
    storage.check()
    memories, status = providers.recall(question)
    answer = providers.interpret(preview, question, memories)
    result = Analysis(
        id=uuid4(),
        created_at=datetime.now(UTC),
        image=metadata,
        question=question,
        answer=answer,
        model=providers.MODEL,
        memories_used=len(memories),
        memory_status=status,
    )
    storage.save(result)
    return result


@app.get("/api/v2/analyses/{run_id}")
def find_analysis(run_id: UUID) -> Analysis:
    return storage.get(run_id)


@app.post("/api/v2/analyses/{run_id}/corrections", status_code=201)
def correct(run_id: UUID, correction: Correction) -> Receipt:
    run = storage.get(run_id)
    feedback_id = uuid4()
    storage.correct(run.id, feedback_id, correction.text)
    return Receipt(id=feedback_id, memory_saved=providers.remember(run, correction.text))
