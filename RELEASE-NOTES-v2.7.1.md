# R,K,A CHAT v2.7.1 — Developer Protocol & Pairing Docs

## Added
- Independent versioned Protocol Buffers schema: `backend/protocol/rka-message.proto` (`rka.chat.v1`).
- Message type registry and capability flags for text, media, location, contacts, polls, reactions, interactive cards, system events, and call events.
- Authenticated `GET /api/bot/v1/schema` endpoint for bot developers.
- SDK helpers `getMessageSchema()` and `sendStructuredMessage()` for the currently supported text/media types.
- Public developer portal at `/developers/` with quick start, message types, REST endpoints, webhooks, and pairing documentation.
- Account-linking documentation that distinguishes RKA Web device pairing from WhatsApp account linking.

## Compatibility and limits
- Current Bot API send support: text, image, video, audio, document, sticker.
- Location, contact, poll, reaction, and interactive message types are defined in the schema but explicitly marked not yet supported for cross-client sending/rendering.
- Existing RKA Android-to-Web QR pairing remains the supported device-link flow.
- A WhatsApp personal-account QR/pairing bridge is **not implemented** in this release. The RKA bot token and RKA QR pairing do not log in to WhatsApp.
- RKA's schema is independent and not wire-compatible with WhatsApp's protocol. WAProto is used as public research reference only; no upstream schema file is bundled.

## Validation
- Backend syntax check: passed.
- Unit tests: 36/36 passed.
- Android Gradle build, browser multi-user QA, live pairing QA, and WhatsApp provider integration: not run.
