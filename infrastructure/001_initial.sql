CREATE EXTENSION IF NOT EXISTS postgis;
CREATE SCHEMA IF NOT EXISTS satquery_v2;

CREATE TABLE IF NOT EXISTS satquery_v2.analyses (
    id uuid PRIMARY KEY,
    created_at timestamptz NOT NULL,
    result jsonb NOT NULL,
    footprint geometry(MultiPolygon, 4326)
);

CREATE TABLE IF NOT EXISTS satquery_v2.corrections (
    id uuid PRIMARY KEY,
    analysis_id uuid NOT NULL REFERENCES satquery_v2.analyses(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    body text NOT NULL CHECK (length(body) BETWEEN 1 AND 2000)
);
