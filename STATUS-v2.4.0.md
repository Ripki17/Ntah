# Status QA — R,K,A CHAT v2.4.0

| Check | Result |
|---|---|
| Backend JavaScript syntax (`npm run check`) | PASS |
| Web Client JavaScript syntax | PASS (included in `npm run check`) |
| Backend unit tests | PASS — 12/12 |
| Android XML parse | PASS — 146 XML files, 0 parse errors |
| Android Gradle/Kotlin compile | NOT VERIFIED — Gradle 8.13 wrapper could not download because `services.gradle.org` DNS/network was unavailable |
| Android device runtime / crash QA | NOT RUN |
| Admin Android build/runtime | NOT RUN |
| PostgreSQL live migration/import/restore | NOT RUN — requires deployment PostgreSQL instance |
| LiveKit SFU integration / cross-device call QA | NOT RUN — requires configured LiveKit service and real devices/browsers |
| Production E2EE | NOT IMPLEMENTED — only envelope/device-bundle transport scaffolding exists |
| ZIP archive integrity | Pending archive creation |

## Scope boundary

This is a development source bundle, not a signed APK or production-certified release. PostgreSQL mode is a JSONB single-writer compatibility bridge, not a normalized relational migration. Group call source requires an independently operated LiveKit SFU. Android/Web one-to-one media interoperability is not device-certified. No 100% WhatsApp/Telegram/Discord parity is claimed.

Developer/bot covert access to private chats is intentionally excluded. Moderation is report-based and limited to explicitly submitted evidence, with role restrictions, audit logs, and appeals. Normal server-stored messages are still application-readable; do not claim E2EE.

Before production, deploy staging, take and test a backup, run live PostgreSQL and LiveKit tests, build/sign both Android apps with the original signing keys, and run Android/browser security and crash tests.
