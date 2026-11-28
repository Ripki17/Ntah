# R,K,A CHAT v2.7.5 — Message capability activation

## Integrated in this release

- One shared message-envelope validator is used by the REST message endpoint and native WebSocket delivery path.
- The Bot API adds `POST /api/bot/v1/sendStructuredMessage`; the SDK exposes `sendStructuredMessage`, `ctx.replyWithStructuredMessage`, and `ctx.sendStructuredMessage`.
- The capability endpoint and developer JSON are generated from the runtime registry, so `sendable`, `schema_only`, and `internal` flags match server validation.
- Structured payloads are stored with the message in the existing JSON database / PostgreSQL JSONB runtime snapshot. Android's existing `body` column carries the structured JSON without a destructive SQLite migration.
- Web keeps structured previews with escaped text. Android adds a generic rich-message renderer for title, body, code, and option/item lists.
- Payload validation includes a 64 KiB JSON limit, coordinate bounds, poll option limits, carousel/album item limits, and code-block bounds.

## Scope and limitations

- This enables a defined user-facing subset of the master schema, not every WAProto declaration.
- Generic rendering is not the same as full interactive workflow support. Poll voting, form submission, task synchronization, commerce transactions, live-location sessions, and payment processing still need dedicated APIs and client interactions.
- Internal cryptographic payloads, key distribution, history/device sync, call signaling, receipts, presence, and protocol-control messages remain unavailable to public send endpoints.
- PostgreSQL continues using the versioned JSONB runtime snapshot; this release does not claim a normalized relational-message migration.
- Android source changes are included, but APK compilation/signing must be verified in the Android build environment.
