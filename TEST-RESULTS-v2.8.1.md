# R,K,A CHAT v2.8.1 — Validation Results

| Check | Result |
|---|---:|
| Backend syntax (`npm run check`) | PASS |
| Backend unit tests | 94 passed / 0 failed |
| HAWIYA syntax (`npm run check`) | PASS |
| Recursive HAWIYA JS syntax files | 211 checked / 0 failed |
| HAWIYA unit + mock tests | 10 passed / 0 failed |
| HAWIYA npm package dry-run | PASS; no node_modules included |
| ZIP integrity | verified at packaging |

## HAWIYA mocked scenario

The mocked runtime test sends a private RKA `/start` update through polling, maps it to the HAWIYA dispatcher, then asserts that the bot posts a reply to the same private RKA chat using `/api/bot/v1/sendMessage`.

## Not run / not certified

- Live RKA account pairing and Pterodactyl deployment.
- Real device-to-server message round-trip.
- Android client APK compilation for v2.8.1.
- Group/community Bot API behavior (not implemented).

Automated mock tests are not a substitute for a live staging test.
