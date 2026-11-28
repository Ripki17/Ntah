# Deploy Quickstart — R,K,A CHAT v3.8.0

1. Backup `.env`, `backend/data`, media storage, bot token vault, and Android signing material.
2. Deploy backend v3.8.0 first. Keep the existing `.env` and production secrets outside the ZIP.
3. Install production dependencies and run `npm run check` and `npm run test:unit` in `backend/`.
4. Restart the backend and check `/api/health` plus `/api/bot/v1/schema`.
5. Replace HAWIYA source with v1.8.0 in `/home/container`. Preserve `RKA_TOKEN_VAULT_SECRET`, `RKA_TOKEN_FILE`, and its persistent `data/` directory.
6. Build the Android client in CI using Gradle 8.13 and the existing signing key. Android version is 3.8.0 / versionCode 380.
7. Open `/developers/ai-rich-blocks.html` to confirm the published examples and message schema.

Do not run `npm audit fix --force` as a generic deployment step. Review dependency updates separately.

The Full and Backend archives contain private backup data/media. Store them privately; do not upload to public repositories.
