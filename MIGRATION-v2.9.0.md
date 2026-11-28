# v2.9.0 upgrade and compatibility notes

## Before upgrading

1. Stop the backend and create a full backup of `DATA_DIR` (database file, media, and temporary upload data). If PostgreSQL is enabled, take a database snapshot too.
2. Keep the existing `.env`, `JWT_SECRET`, `ADMIN_PASSWORD`, SMTP values, Firebase service-account file, and Android signing keystore. Do not replace these with package defaults.
3. Keep the same Android application ID and signing key. The source sets `versionCode 290` and `versionName 2.9.0`; it does not include an APK.
4. Do not run two backend writers against the same JSON or PostgreSQL state. The PostgreSQL adapter still uses a single-writer JSONB snapshot.

## Data compatibility

- Existing database records are normalized on startup. Missing `sessions` and `mediaUploads` arrays are initialized automatically; existing users, conversations, messages, devices and media are retained.
- Existing JWTs without a `sid` remain accepted until their previous expiry/auth-version checks reject them. They are reported as legacy by `GET /api/sessions`; after users log in again, the new session is tracked and can be revoked individually.
- New user login and browser exchange flows issue seven-day session-bound JWTs. The backend maintains at most 20 active sessions per account.
- Password recovery invalidates previous sessions and native device credentials. Logout-all also revokes public E2EE device bundles and removes registered push tokens.
- Upload sessions live under `DATA_DIR/uploads`, expire after 24 hours, and are owner-scoped. Preserve this directory while an upload is in progress; terminal/expired chunks are cleaned automatically.

## API changes

### Session inventory
`GET /api/sessions` now returns:

```json
{
  "sessions": [],
  "devices": [],
  "legacyTokenActive": false
}
```

`DELETE /api/sessions/:id` revokes one JWT session. `DELETE /api/devices/:id` revokes the device, its associated sessions and push tokens. `POST /api/auth/logout-all` invalidates all account sessions/devices.

### E2EE public key directory
`GET /api/e2ee/bundles/:userId` intentionally no longer exposes the full `oneTimePreKeys` array. It returns a remaining count. Clients that implement a compatible key protocol must claim one key using:

`POST /api/e2ee/bundles/:userId/:deviceId/claim`

Body:

```json
{
  "requestId": "stable-idempotency-id",
  "requesterDeviceId": "published-device-id"
}
```

The requester device must have an active public bundle. Reuse the same `requestId` for an HTTP retry. This server-side directory mechanism does not itself encrypt chats and does not replace the Signal Protocol client work.

### Android native media uploads
The updated Android client uses `/media/uploads/init`, `/media/uploads/:id/chunks/:index`, and `/media/uploads/:id/complete` with the existing native device authorization header. Existing `/media/:id` raw upload remains available for older installed clients.

## Rollback

1. Stop the application.
2. Restore the pre-upgrade `DATA_DIR` snapshot (and PostgreSQL snapshot when used).
3. Restore the previous source package and `.env` separately.
4. Do not roll back only application code while keeping a half-upgraded data directory unless the migration has been validated in staging.

The v2.9.0 changes are additive to the JSON state model, but production rollback still requires a tested data backup.
