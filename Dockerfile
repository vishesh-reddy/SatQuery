FROM ghcr.io/astral-sh/uv:0.14.0 AS uv
FROM python:3.13-slim AS base
COPY --from=uv /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev && useradd --create-home satquery
COPY backend/vision.py ./backend/vision.py
COPY satquery/ ./satquery/

FROM base AS test
RUN uv sync --frozen
COPY tests/ ./tests/
USER satquery
CMD ["/app/.venv/bin/python", "-m", "pytest", "-q", "-p", "no:cacheprovider"]

FROM base AS runtime
USER satquery
EXPOSE 8000
CMD ["/app/.venv/bin/uvicorn", "satquery.api:app", "--host", "0.0.0.0", "--port", "8000"]
