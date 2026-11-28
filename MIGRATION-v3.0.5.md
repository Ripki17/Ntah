# Migration guide — v3.0.5

## Data compatibility

- No database schema migration is required for the universal Rich presentation fields.
- Existing stored messages are normalized in memory when read. The original `type`, `messageType`, native code, body and media IDs remain the source of semantic truth.
- New sends persist an additive presentation descriptor. Old clients can ignore that metadata and continue to read the original message fields.
- The view-once recipient-safe projection removes duplicate presentation text before REST/realtime delivery; do not bypass `presentationForRecipient()` in new message endpoints.

## Backend origin

Set the following values in the **active server `.env`** (not only the example file):

```env
PUBLIC_ORIGIN=https://rkachat.rkadesignpanel.my.id
CORS_ORIGIN=https://rkachat.rkadesignpanel.my.id
```

Keep the CORS origin as an origin only, without a trailing slash or `/api`. Android `client-android/server.properties` is already aligned:

```properties
serverUrl=https://rkachat.rkadesignpanel.my.id
```

The Web client uses same-origin relative `/api` routes. This source update cannot edit the environment file on the live server.

## Safe deployment sequence

1. Back up the active `DATA_DIR` and current server `.env`.
2. Preserve JWT/session secrets, SMTP credentials, Firebase service-account file, database credentials, TURN/LiveKit secrets, and Android signing keystore.
3. Deploy to staging first and confirm `/api/health`, `/api/config`, `/web/`, CORS preflight, and Socket.IO/native WebSocket connection.
4. Run backend `npm run check` and `npm run test:unit`.
5. Build Android using the project's Gradle 8.13 wrapper in an environment that can resolve the Gradle distribution and Android dependencies.
6. Test ordinary text formatting, links, mentions, every major media family, rich interactions, view-once privacy, edit/reply/search and receipts with two accounts.
7. Back up again before production rollout; preserve the existing data directory and signing identity.

Do not replace `.env` with `.env.example`, do not reset `DATA_DIR`, and do not ship an APK built with a different signing key.
