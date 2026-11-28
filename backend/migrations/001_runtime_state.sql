-- Migration 001: PostgreSQL runtime state store.
-- Compatibility phase: the legacy domain model persists one versioned JSONB
-- snapshot. This is a migration bridge, not a completed normalized schema.
CREATE TABLE IF NOT EXISTS rka_schema_migrations (
  version INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS rka_runtime_state (
  singleton_id SMALLINT PRIMARY KEY CHECK (singleton_id = 1),
  schema_version INTEGER NOT NULL DEFAULT 1,
  revision BIGINT NOT NULL DEFAULT 0,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
INSERT INTO rka_schema_migrations(version, name)
VALUES (1, 'runtime_jsonb_state') ON CONFLICT (version) DO NOTHING;
