# Deploy quickstart — R,K,A CHAT v3.0.5

1. Use Node.js 20 or newer.
2. Back up your current `DATA_DIR` and active `.env`.
3. Merge the new source into the deployment directory while preserving the live `.env`, `data/`, Firebase service account, upload storage, backup directory, and Android signing material.
4. In the active `.env`, align `PUBLIC_ORIGIN` and `CORS_ORIGIN` to `https://rkachat.rkadesignpanel.my.id`. Keep secrets and database settings unchanged.
5. Confirm `client-android/server.properties` contains `serverUrl=https://rkachat.rkadesignpanel.my.id` before building the Android client.
6. Install backend dependencies with `npm ci` when a lockfile is present (otherwise use the repository's existing install workflow), then run `npm run check` and `npm run test:unit` inside `backend/`.
7. Run the server on staging. Verify `/api/health`, `/api/config`, `/web/`, CORS, Socket.IO and native WebSocket before promoting it.
8. Build Android with `./gradlew :app:assembleRelease` on a machine with a working Gradle distribution/network and Android SDK. Sign with the same key as the currently installed app.
9. Test with two accounts, especially ordinary rich text, media, edit history, view-once privacy, delivery/read receipts, reconnect and cross-platform rendering.
10. Promote only after staging passes; retain a tested rollback backup.

This source package does not deploy itself to your active host and does not include an APK. Do not overwrite your production `.env` or `DATA_DIR` with sample files.
