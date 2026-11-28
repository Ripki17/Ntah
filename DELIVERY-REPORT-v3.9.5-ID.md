# R,K,A CHAT 3.9.5 — Delivery Report

## Delivered

- Full integrated source tree for backend, Android client/admin, Web, HAWIYA native bot, Bot SDK, JSON message schema, and RKA protobuf definitions.
- 168 bubble-sendable message types; 3 action-sendable types; 5 specialized-sendable domain operations.
- 19 schema-only, 17 internal, and 8 server-generated types explicitly separated from public message sends.
- Authenticated pin/unpin/list endpoints, story like action, disappearing-message settings, group description, and workspace membership request API contracts.
- Server event types are not accepted as client-authored or bot-authored messages.
- Per-recipient old-client fallback remains in place; client build is 395.

## Test result

- Backend: 195/195 unit tests PASS; syntax check PASS.
- HAWIYA: 26/26 tests PASS; syntax check PASS.
- Public registry parity: 168/168.
- Android/Admin XML: 163/163 parsed.
- Schema JSON: 220 definitions and six explicit support classes.

## Build limitations

No APK/AAB, protobuf-compiled output, live staging result, or production deployment is included. Gradle 8.13 could not be fetched because `services.gradle.org` DNS was unavailable; `protoc` is not installed in the environment.

## Distribution safety

The active `.env`, signing keys, and HAWIYA token vault are not included. Project source data and media supplied in the original working archive are preserved in the source tree. Keep the package private and backup production data/configuration independently before deploying.
