# Deploy R,K,A CHAT v2.9.0

## 1. Back up and stop

Stop the existing backend process first. Back up the full `DATA_DIR` (database snapshot, media files, and upload chunks), the current source, and PostgreSQL if enabled. Preserve `.env`, SMTP credentials, Firebase service-account configuration, `JWT_SECRET`, admin credentials, and the Android signing keystore separately.

## 2. Replace source safely

Upload the v2.9.0 source contents over the existing application source. Do **not** overwrite the existing `DATA_DIR`, `.env`, media directory, Firebase service-account file, or signing keystore with sample/default files. Keep the same `DATA_DIR` path. Ensure Node.js 20 or newer is used.

## 3. Install and validate backend

From `backend/`:

```bash
npm install
npm run check
npm run test:unit
npm start
```

The release should report 119/119 unit tests passing. If PostgreSQL is enabled, keep exactly one backend writer for this snapshot persistence adapter. It is not yet a normalized multi-writer database schema.

## 4. Verify health and security controls

Open `/api/health`, sign in through Web, then open **Perangkat**. Check that the current Web session and active linked Android device appear. In staging, revoke a test device and confirm it is disconnected; test logout-all with a second test account. Do not test account-wide revocation on the production owner account first.

## 5. Verify resumable uploads in staging

Send a file larger than 2 MiB from Android. Interrupt the network after a chunk, reconnect, and retry. The server should resume at `nextIndex`, accept an identical chunk retry, reject a conflicting chunk, and allow the recipient to download the completed media. Keep `DATA_DIR/uploads` writable by the backend account; chunk directories use restricted permissions and expire after 24 hours.

## 6. Android build and release

The source sets `versionCode 290` and `versionName 2.9.0`. Build `:app:assembleRelease` in Android Studio or CI with Gradle 8.13 and dependencies reachable. Sign with the **same keystore** used by installed R,K,A CHAT builds. The APK is not included in this package because the local Gradle wrapper download was blocked by DNS. Validate login, upload/resume, Inbox, threads, search, chat, calls, and notifications on two actual devices before release.

## 7. External services still required

- SMTP for email OTP and account recovery.
- FCM service account and matching Firebase Android app config for push delivery.
- LiveKit SFU with public WSS/media ports and TURN strategy for group calls.
- A real payment provider before accepting paid orders; current order records are not payment transactions.
- Object storage/CDN before scaling media beyond local disk.

Do not advertise production E2EE until client-side Signal Protocol implementation, encrypted attachments, key recovery, cross-device interoperability and independent security review are complete.
