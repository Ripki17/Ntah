# Status v2.7.1

Implemented:
- Independent `rka.chat.v1` protobuf schema and JS message capability registry.
- Authenticated bot schema endpoint.
- Bot SDK schema discovery and structured text/media helper methods.
- Public `/developers/` documentation page and API/schema/account-pairing docs.
- Clarified RKA Web QR linking versus WhatsApp account bridge.

Validation:
- `npm run check`: passed.
- `npm run test:unit`: 36/36 passed.
- ZIP integrity: passed (archive verified with unzip test).

Not implemented / not verified:
- Cross-client rich renderers for location, contact card, poll, reaction and interactive cards (schema only).
- WhatsApp account QR/pairing-code bridge.
- Android Gradle build and device/browser end-to-end QA.
