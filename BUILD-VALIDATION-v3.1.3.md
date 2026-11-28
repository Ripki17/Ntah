# Build and validation — v3.1.3

## HAWIYA Native Bot v1.1.2

- `npm run check`: PASS.
- `npm test`: 17/17 PASS.
- Console-prompt tests: valid pasted code, malformed input, and no code echo in application output.
- Pairing client test: health preflight and one-time `POST /api/bot/v1/pair` contract.
- ZIP integrity and SHA-256: PASS.

## Android client

- Updated only Bot Saya pairing sheet guidance text.
- Android client metadata incremented to `versionCode 313` / `versionName 3.1.3`.
- Android Gradle build: NOT RUN in this environment. No APK is included or claimed.

## Live network

The supplied backend URL is configured as `https://rkachat.rkadesignpanel.my.id`. The check environment could not resolve this hostname during packaging, so a live health check from the user's Pterodactyl container remains required. HAWIYA performs `/api/health` before prompting for a pairing code and will not request/consume the code when health validation fails.
