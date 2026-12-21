"""Thin adapters. Only human corrections are submitted to the v2 memory bank."""

import asyncio
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from fastapi import HTTPException
from hindsight_client import Hindsight
from PIL import Image

from backend import vision

from .contracts import Analysis

MODEL = vision.MODEL


def interpret(image: Image.Image, question: str, memories: list[str]) -> str:
    # The v1 prompt is shared, but the Flask app and its initialization never run.
    with TemporaryDirectory(prefix="satquery-") as directory:
        path = Path(directory) / "preview.jpg"
        image.thumbnail((1536, 1536))
        image.save(path, quality=90)
        try:
            return vision.analyze_satellite_image(
                str(path), question, memory_context="\n".join(memories)
            )
        except Exception as exc:
            raise HTTPException(502, "Vision analysis failed.") from exc


async def _memory(query: str, *, write: bool) -> list[str]:
    client = Hindsight(
        base_url=os.getenv("HINDSIGHT_BASE_URL", "https://api.hindsight.vectorize.io"),
        api_key=os.environ["HINDSIGHT_API_KEY"],
        timeout=8,
        max_attempts=1,
    )
    bank = os.getenv("SATQUERY_BANK", "satquery-v2")
    try:
        if write:
            await client.aretain(bank_id=bank, content=query)
            return []
        response = await client.arecall(bank_id=bank, query=query)
        return [item.text[:800] for item in (response.results or [])[:5] if item.text]
    finally:
        await client.aclose()


def recall(question: str) -> tuple[list[str], str]:
    if not os.getenv("HINDSIGHT_API_KEY"):
        return [], "disabled"
    try:
        return asyncio.run(_memory(question, write=False)), "available"
    except Exception:
        return [], "unavailable"


def remember(run: Analysis, text: str) -> bool:
    if not os.getenv("HINDSIGHT_API_KEY"):
        return False
    try:
        asyncio.run(
            _memory(
                f"Analyst feedback on image {run.image.sha256}. Question: {run.question}\n"
                f"Correction: {text}",
                write=True,
            )
        )
        return True
    except Exception:
        return False
