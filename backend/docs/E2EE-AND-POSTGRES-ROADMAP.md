# E2EE and PostgreSQL implementation boundary — v2.4.0

## E2EE status: transport scaffolding only; not production E2EE

The server now has a bounded opaque-ciphertext envelope validator, public device-bundle registry endpoints, and storage/relay fields that avoid interpreting an encrypted payload as message text. This does **not** make the client end-to-end encrypted: the Android and browser clients in this bundle do not establish authenticated Signal Protocol sessions, perform X3DH/PQXDH prekey negotiation, maintain Double Ratchet state, verify signed prekeys, encrypt attachments, or securely back up/recover encryption identity keys.

Do not enable an “E2EE” badge or tell users their chats are E2EE. Production work should integrate a reviewed implementation such as the Signal `libsignal` family, follow its supported API/lifecycle, and pass multi-device interoperability, replay, downgrade, key rotation, attachment encryption, backup/recovery, and independent security review. Signal documents that `libsignal` exposes Java/Swift/TypeScript APIs and implements the Signal Protocol including Double Ratchet; its repository also warns that use outside Signal is unsupported and APIs can change. See https://github.com/signalapp/libsignal.

Until those client gates are passed, TLS/WSS protects data in transit but the server may process and persist readable message content. Server/database operators with privileged infrastructure access may technically access this data. This is why this project does not offer covert developer or bot access to private chat histories.

## PostgreSQL status: runtime persistence bridge

`DB_DRIVER=postgres` uses `pg` and a PostgreSQL-backed versioned JSONB state row (`rka_runtime_state`). On an empty PostgreSQL database, `PG_IMPORT_JSON_ON_EMPTY=true` imports the existing JSON snapshot once. A PostgreSQL advisory lock allows a single backend writer process for this legacy state model. Runtime reads/writes go through PostgreSQL after initialization.

This is a working migration bridge, **not a normalized relational migration**. It does not yet provide per-domain SQL tables, fine-grained row transactions, multi-writer horizontal scaling, or high-volume query indexes. Keep one backend writer, take a backup, dry-run import, compare counts/checksums, and restore-test before switching production. A future normalized migration should introduce tables for users, devices, conversations, memberships, messages, receipts, reports, bots, locations, and media metadata with foreign keys, idempotent migrations, transactional message/receipt writes, and point-in-time recovery.

## Group calls / interop status

Group calls use a LiveKit SFU and short-lived participant tokens minted by this backend. The web client uses LiveKit JS and the Android client uses LiveKit Android SDK. A deployed SFU, valid TLS/WebSocket route, firewall/media ports, TURN strategy, microphone/camera permissions, and cross-device QA are required. Call signaling bridges native WebSocket and Socket.IO events for one-to-one calls, but end-to-end media interoperability still requires device/network testing; it is not certified merely by source inspection.

## Moderation privacy

Moderation is report-based. A reporter may attach a specific message they can access; admins can review the submitted evidence, classify the report, apply reviewed tags, and handle appeals. Actions are audit-logged. There is no hidden all-chat browser, secret API, developer bot scope, or covert message tap. This is an intentional privacy boundary. For urgent safety/legal cases, follow a documented legal request process with scoped authorization, retention, and audit controls rather than hidden continuous surveillance.

## v2.9.0 status update

The public E2EE device directory now supports a requester-authenticated one-time-prekey claim endpoint with stable request IDs, idempotent retries, requester rate limiting, and preservation of consumed prekey IDs across bundle republishing. This is key-directory lifecycle hardening only: Android/Web still do not implement a complete reviewed Signal Protocol session, Double Ratchet, identity verification, encrypted attachments, or secure key recovery.

PostgreSQL remains the single-writer JSONB snapshot adapter; the normalized relational schema migration and tested production cutover are still outstanding.
