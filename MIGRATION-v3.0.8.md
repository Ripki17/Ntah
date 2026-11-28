# Migration v3.0.8

No database schema migration is introduced by the visual refresh or LiveKit URL validation.

## Before deploying
1. Back up the existing `DATA_DIR` and active `.env`.
2. Preserve Firebase config, Android signing keystore and existing user/session data.
3. Set `PUBLIC_ORIGIN=https://rkachat.rkadesignpanel.my.id` and `CORS_ORIGIN=https://rkachat.rkadesignpanel.my.id` if that is the actual browser origin.
4. Set `LIVEKIT_URL=wss://<your-real-livekit-hostname>` on the backend only. This hostname must resolve to the SFU and be included in the TLS certificate SAN.
5. Keep `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` server-side. Do not ship them in Android/Web config.
6. Deploy to staging, test `/api/health`, WebSocket `/socket.io`, native `/native`, login, messaging, audio and video rooms; then promote if checks pass.

The repository does not infer or overwrite production LiveKit hostnames and certificates. Use the real hostname and certificate issued for your deployment.
