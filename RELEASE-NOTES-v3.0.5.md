# R,K,A CHAT v3.0.5 — Universal Rich Message Experience

Consolidated source update across v3.0.1–v3.0.5, based on the v3.0.0 tree. Existing messaging, social, media, community, and HAWIYA features are retained.

## Universal Rich message contract

- Every user-visible plaintext message now receives `rka.universal-message-card.v1` presentation metadata (`rka.rich.v1`, presentation version 2, `layout: message-card`).
- Semantic wire types remain unchanged. Plain text stays `text`, media stays its media type, and structured message types keep their original kind. This protects existing edit, reply, search, receipt, and client compatibility behavior.
- Web now presents every message with a shared type badge/card shell. Ordinary text automatically uses safe inline formatting for **bold**, *italic*, ~~strike~~, `inline code`, headings, quotes, bullet lists, URL/email/phone links, and `@mention` lookup.
- Android now routes ordinary text through the Rich text binder and displays a message-kind header across visible text, media, file, interactive, and rich messages. Media/interactive renderers remain specialized inside the shared bubble shell.
- Encrypted envelopes remain opaque; E2EE ciphertext is never turned into plaintext Rich content.
- View-once text is stripped from the duplicated Rich `presentation.text`, `presentation.content.text`, and payload for recipients. The generic Socket.IO event also carries the recipient-safe representation.

## Backend and deployment alignment

- Android `server.properties` targets `https://rkachat.rkadesignpanel.my.id`.
- `backend/.env.example` now documents the same `PUBLIC_ORIGIN` and `CORS_ORIGIN`.
- Runtime message schema discovery and the static developer schema document the universal presentation contract.

## Validation

- Backend syntax check: PASS.
- Backend unit tests: 137/137 PASS.
- HAWIYA syntax check and tests: 10/10 PASS.
- Android XML resources: 144/144 valid.
- Android Kotlin/Gradle compile: NOT VERIFIED. Gradle wrapper could not download Gradle 8.13 because DNS resolution for `services.gradle.org` failed in this environment. No APK is included.
- Live backend health/CORS/Socket.IO: NOT VERIFIED. Requests to the supplied domain could not resolve DNS in this environment; configuration is aligned in source only.
- Two-account staging, FCM delivery, LiveKit, and third-party media integrations: NOT RUN.

See `STATUS-v3.0.5.md`, `PARITY-MATRIX-v3.0.5.md`, `MIGRATION-v3.0.5.md`, `BUILD-VALIDATION-v3.0.5.md`, and `TEST-RESULTS-v3.0.5.md`.
