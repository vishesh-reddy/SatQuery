import os
from uuid import UUID

import psycopg
from fastapi import HTTPException
from psycopg.types.json import Jsonb

from .contracts import Analysis


def connect():
    url = os.getenv("SATQUERY_DATABASE_URL")
    if not url:
        raise HTTPException(503, "Configure SATQUERY_DATABASE_URL to enable history.")
    return psycopg.connect(url, connect_timeout=4)


def check():
    with connect() as db:
        db.execute("SELECT postgis_version(), footprint FROM satquery_v2.analyses LIMIT 0")
        db.execute("SELECT id FROM satquery_v2.corrections LIMIT 0")


def save(result: Analysis):
    with connect() as db:
        db.execute(
            "INSERT INTO satquery_v2.analyses (id, created_at, result) VALUES (%s, %s, %s)",
            (result.id, result.created_at, Jsonb(result.model_dump(mode="json"))),
        )


def get(run_id: UUID) -> Analysis:
    with connect() as db:
        row = db.execute(
            "SELECT result FROM satquery_v2.analyses WHERE id = %s", (run_id,)
        ).fetchone()
    if not row:
        raise HTTPException(404, "Unknown analysis.")
    return Analysis.model_validate(row[0])


def correct(run_id: UUID, feedback_id: UUID, text: str):
    with connect() as db:
        db.execute(
            "INSERT INTO satquery_v2.corrections (id, analysis_id, body) VALUES (%s, %s, %s)",
            (feedback_id, run_id, text),
        )
