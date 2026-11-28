# R,K,A CHAT Bot Webhooks (v2.2)

After authenticating with the bot token, call `POST /api/bot/v1/setWebhook` with `{ "url": "https://public.example/webhook" }`. The endpoint only accepts public HTTPS destinations. The response returns a randomly seeded signing secret once; keep it in a secret manager. `GET /api/bot/v1/webhook` returns status and URL without the secret. Disable with `{ "url": "" }`.

Incoming update body is JSON `{ update_id, message }`. Headers: `X-RKA-Timestamp` (Unix milliseconds) and `X-RKA-Signature: sha256=<hex>`. Signature is HMAC-SHA256 over `<timestamp>.<raw-body>` with the returned secret. Verify the signature using the raw request bytes before parsing/processing JSON, and reject timestamps older than five minutes. See `RkaChatBot.verifyWebhook(...)` in the SDK.

Only HTTPS public endpoints are accepted; DNS answers containing private/reserved addresses are rejected, requests do not follow redirects, and the server uses a five-second timeout. Failed webhook deliveries remain available through long polling as a fallback. Keep webhook endpoints idempotent because retries/manual polling can produce repeat handling.

The bot still receives only updates from users who initiated a conversation with that bot. This API does not expose private user-to-user chat history.
