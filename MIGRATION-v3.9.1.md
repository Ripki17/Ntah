# Migration to R,K,A CHAT 3.9.1

1. Back up the current backend `.env`, database/data directory, media uploads, signing keys, and HAWIYA persistent volume.
2. Deploy the updated backend source without replacing existing production `.env` or live data.
3. This update adds no runtime dependency. Run `npm install --omit=dev` only if the deployment environment needs to reconcile package metadata.
4. Run `npm run check` and `npm run test:unit` in `backend`.
5. Build and sign Android client 3.9.1 using the same signing key as the installed application. Do not install a differently signed APK over production.
6. Update the Web client with the backend static files. Web announces `clientVersionCode: 391` and sends `X-RKA-Client-Version: 391`.
7. Update HAWIYA/SDK packages when used. Preserve the existing encrypted token vault, persistent data, and environment secrets.

No database migration is required: new message payloads remain JSON within the existing message record. Existing messages are not rewritten. Old clients receive a temporary text projection for new message types; after upgrade, history requests return the original rich payload.
