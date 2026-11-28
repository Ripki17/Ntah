# R,K,A CHAT v2.7.8 — Rich Message Parity and Validation Hardening

## Changes

- Added Web composer types for code blocks, tables, map/location cards, rich-text messages, and HTTPS link previews.
- Added Android composer actions for the same five message families.
- Added dedicated Android renderers for code blocks (including copy), bounded tables, maps/locations (validated map link), LaTeX source display, HTTPS link previews, and rich-text bold/italic/underline segments.
- Extended the shared message validator for map coordinates and up to 50 bounded markers, table dimensions (12 columns / 30 rows), HTTPS-only link previews, and rich-text segment shapes.
- Marked `form_response` as `server_only`; direct and nested public-message attempts are rejected so form answers cannot be broadcast to the entire conversation. Form submissions still use the per-member private response flow.
- Retained prior poll/event/form, rich card/carousel, quiz, checklist/task, survey, feedback, reminder, catalog/cart/order, and structured-media flows from previous releases.

## Validation

- `backend npm run check`: PASS.
- `backend npm run test:unit`: PASS, 58/58.
- Integration harness: NOT RUN against live staging. First refused without explicit staging opt-in; with opt-in, it could not connect to a backend at `127.0.0.1:3000` (`fetch failed`). No live Android/Web two-account realtime result is claimed.
- Android Gradle compile: NOT VERIFIED. `bash gradlew --offline :app:compileDebugKotlin` attempted to download Gradle 8.13 but failed DNS resolution for `services.gradle.org`. Standalone Kotlin parser reported no syntax errors, but Android API/type compilation is not a substitute for Gradle build.
- Archive contents and checksums are validated during packaging.

## Capability boundary

The master protobuf contains over a thousand declarations because it includes nested data structures, enums, control-plane events, call signaling, encryption/key exchange, receipts, device sync, and history sync. These are not all ordinary user messages. The RKA capability registry contains 135 message declarations: 77 public-sendable families, 1 server-only family (`form_response`), 40 schema-only families, and 17 internal families. Sendable means validated and renderable; it does not mean every type has a dedicated interactive workflow.

Still not claimed as production-complete: payment gateway settlement/refunds, production E2EE and key distribution, live-location streaming sessions, WebRTC camera/microphone transport, device/history sync, reminder push scheduling, and real-device two-account Android↔Web staging verification. `invoice`/`payment_receipt` are informational only, not proof or processing of payment.
