# Deployment quickstart v3.0.0

1. Back up `DATA_DIR`, `.env`, Firebase service account file, Android signing files and current source.
2. Install Node.js 20+ and upload `backend/` to the Node app directory.
3. Preserve `.env`; add optional `TENOR_API_KEY`, `TRANSCRIPTION_API_URL`, `TRANSCRIPTION_API_KEY`, and `TRANSCRIPTION_MODEL` only when those providers are configured.
4. Install FFmpeg with libwebp support for media trim, GIF creation, and server-side sticker conversion.
5. Configure the existing LiveKit SFU/TURN endpoints for voice rooms. Keep LiveKit secrets only on the server.
6. Run `npm install`, `npm run check`, `npm run test:unit`, then start one backend instance.
7. Use HTTPS/WSS reverse proxy. Forward `/native` and `/socket.io` WebSocket upgrades and allow write access only to `DATA_DIR`.
8. Verify account login, Web + Android session list, a small media upload, recurring schedule creation/cancellation, sticker pack install/use, and event access in staging before production cutover.
9. Build Android locally/CI with the existing keystore and verify a real device before releasing an APK. This package intentionally contains no unverified APK.

Optional provider settings and exact operational boundaries are documented in `MIGRATION-v3.0.0.md` and `STATUS-v3.0.0.md`.
