'use strict';

/**
 * PostgreSQL persistence adapter for the legacy in-memory domain model.
 * It stores one versioned JSONB snapshot and serializes writes through a
 * dedicated advisory-locked connection. This provides durable PostgreSQL
 * runtime storage without pretending the application has already completed
 * a normalized relational rewrite. Run one backend writer per database.
 */
class PostgresStateStore {
  constructor({ connectionString, ssl = false }) {
    this.connectionString = connectionString;
    this.ssl = ssl ? { rejectUnauthorized: true } : undefined;
    this.pool = null;
    this.writer = null;
    this.closed = false;
  }

  async connect() {
    const { Pool } = require('pg');
    this.pool = new Pool({ connectionString: this.connectionString, ssl: this.ssl, max: 8, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
    try {
      await this.pool.query('SELECT 1');
      this.writer = await this.pool.connect();
      const lock = await this.writer.query('SELECT pg_try_advisory_lock($1::bigint) AS locked', ['731942061204']);
      if (!lock.rows[0]?.locked) throw new Error('Database PostgreSQL ini sudah memiliki backend writer aktif. Hentikan instance lain sebelum melanjutkan.');
      await this.writer.query(`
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
      INSERT INTO rka_schema_migrations(version, name) VALUES (1, 'runtime_jsonb_state') ON CONFLICT (version) DO NOTHING;
      `);
    } catch (error) {
      if (this.writer) { try { this.writer.release(); } catch (_) {} this.writer = null; }
      try { await this.pool.end(); } catch (_) {}
      this.pool = null;
      throw error;
    }
  }

  async load() {
    const result = await this.writer.query('SELECT state FROM rka_runtime_state WHERE singleton_id = 1');
    return result.rowCount ? result.rows[0].state : null;
  }

  async save(state) {
    if (this.closed || !this.writer) throw new Error('PostgreSQL state store tidak terhubung.');
    await this.writer.query(
      `INSERT INTO rka_runtime_state(singleton_id, schema_version, revision, state, updated_at)
       VALUES (1, $1, 1, $2::jsonb, now())
       ON CONFLICT(singleton_id) DO UPDATE SET
         schema_version = EXCLUDED.schema_version,
         revision = rka_runtime_state.revision + 1,
         state = EXCLUDED.state,
         updated_at = now()`,
      [Number(state.schemaVersion || 1), JSON.stringify(state)]
    );
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    if (this.writer) {
      try { await this.writer.query('SELECT pg_advisory_unlock($1::bigint)', ['731942061204']); } finally { this.writer.release(); }
    }
    await this.pool?.end();
  }
}

module.exports = { PostgresStateStore };
