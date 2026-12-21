import os
from io import BytesIO
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from satquery import images, providers, storage
from satquery.api import app

client = TestClient(app)
base = "/api/v2/analyses"


def sample(fmt="PNG"):
    buffer = BytesIO()
    Image.new("RGB", (12, 8), "navy").save(buffer, format=fmt)
    return ("misleading-name.jpg", buffer.getvalue(), "image/jpeg")


@pytest.fixture(autouse=True)
def no_services(monkeypatch):
    for key in ("GROQ_API_KEY", "HINDSIGHT_API_KEY", "SATQUERY_DATABASE_URL"):
        monkeypatch.delenv(key, raising=False)


@pytest.mark.parametrize("fmt", ["PNG", "JPEG", "WEBP"])
def test_inspect_reads_pixels_not_extension(fmt):
    result = client.post("/api/v2/inspect", files={"image": sample(fmt)})
    assert result.status_code == 200
    assert result.json()["format"] == fmt
    assert result.json()["width"] == 12
    assert result.json()["height"] == 8
    assert len(result.json()["sha256"]) == 64


@pytest.mark.parametrize("bad", [b"", b"pretend", sample("TIFF")[1]])
def test_invalid_data(bad):
    assert client.post("/api/v2/inspect", files={"image": ("fake.png", bad)}).status_code == 415


def test_limits(monkeypatch):
    assert (
        client.post(
            "/api/v2/inspect", content=b"x", headers={"content-length": "22000000"}
        ).status_code
        == 413
    )
    monkeypatch.setattr(images, "MAX_PIXELS", 64)
    assert client.post("/api/v2/inspect", files={"image": sample()}).status_code == 413
    monkeypatch.setattr(images, "MAX_BYTES", 30)
    assert client.post("/api/v2/inspect", files={"image": sample()}).status_code == 413


def test_no_silent_dropping():
    files = [("image", sample()), ("image", sample())]
    assert client.post(base, files=files, data={"question": "compare"}).status_code == 422
    assert client.post(base, files={"image": sample()}, data={"question": "  "}).status_code == 422


def test_offline_mode():
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 503
    assert (
        client.post(base, files={"image": sample()}, data={"question": "Water?"}).status_code == 503
    )
    assert client.post(f"{base}/{uuid4()}/corrections", json={"text": " "}).status_code == 422


def test_provider_failure_cleanup(monkeypatch):
    paths = []

    def fail(path, *args, **kwargs):
        paths.append(Path(path))
        assert paths[0].exists()
        raise RuntimeError("private provider message")

    monkeypatch.setenv("GROQ_API_KEY", "fake")
    monkeypatch.setattr(providers.vision, "analyze_satellite_image", fail)
    monkeypatch.setattr(storage, "check", lambda: None)
    response = client.post(base, files={"image": sample()}, data={"question": "Water?"})
    assert response.status_code == 502
    assert "private" not in response.text
    assert not paths[0].parent.exists()


def test_roundtrip_with_memory_outage(monkeypatch):
    runs = {}
    corrections = []

    async def unavailable(*args, **kwargs):
        raise TimeoutError

    monkeypatch.setenv("GROQ_API_KEY", "fake")
    monkeypatch.setenv("HINDSIGHT_API_KEY", "fake")
    monkeypatch.setattr(providers, "_memory", unavailable)
    monkeypatch.setattr(providers.vision, "analyze_satellite_image", lambda *a, **kw: "Unclear")
    monkeypatch.setattr(storage, "check", lambda: None)
    monkeypatch.setattr(storage, "save", lambda run: runs.update({run.id: run}))
    monkeypatch.setattr(storage, "get", runs.__getitem__)
    monkeypatch.setattr(storage, "correct", lambda *args: corrections.append(args))
    response = client.post(base, files={"image": sample()}, data={"question": "  Water? "})
    assert response.status_code == 201
    result = response.json()
    assert result["memory_status"] == "unavailable"
    assert result["question"] == "Water?"
    url = f"{base}/{result['id']}"
    assert client.get(url).json() == result
    feedback = client.post(url + "/corrections", json={"text": " Reservoir "})
    assert feedback.status_code == 201
    assert feedback.json()["memory_saved"] is False
    assert corrections[0][2] == "Reservoir"


def test_database_error_is_private(monkeypatch):
    def fail():
        raise psycopg.OperationalError("internal DSN")

    monkeypatch.setattr(storage, "check", fail)
    response = client.get("/ready")
    assert response.status_code == 503
    assert "DSN" not in response.text


@pytest.mark.skipif(not os.getenv("TEST_DATABASE_URL"), reason="Requires disposable PostGIS")
def test_postgis(monkeypatch):
    monkeypatch.setenv("SATQUERY_DATABASE_URL", os.environ["TEST_DATABASE_URL"])
    monkeypatch.setenv("GROQ_API_KEY", "fake")
    monkeypatch.setattr(providers.vision, "analyze_satellite_image", lambda *a, **kw: "Unclear")
    assert client.get("/ready").status_code == 200
    assert client.get(f"{base}/{uuid4()}").status_code == 404
    response = client.post(base, files={"image": sample()}, data={"question": "Flood?"})
    assert response.status_code == 201
    url = f"{base}/{response.json()['id']}"
    assert client.get(url).json() == response.json()
    review = client.post(url + "/corrections", json={"text": "Clouds"})
    assert review.status_code == 201
    with storage.connect() as db:
        assert db.execute(
            "SELECT body FROM satquery_v2.corrections WHERE id=%s", (review.json()["id"],)
        ).fetchone() == ("Clouds",)
