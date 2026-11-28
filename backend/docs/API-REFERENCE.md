# R,K,A CHAT API — v2.4.0

Base URL: `https://your-domain.example`

All endpoints below are HTTPS-only in production. JSON endpoints use `Content-Type: application/json`. JWT-protected endpoints require `Authorization: Bearer <jwt>`. Android native-media and native-upgrade routes use `Authorization: Bearer <userId>:<nativeToken>:<deviceId>`.

## Account lifecycle

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/email/register/request` | None | Request email OTP; body: `email, username, displayName, password` |
| POST | `/api/auth/email/register/verify` | None | Verify OTP and create permanent account; body: `email, otp` |
| POST | `/api/auth/email/login` | None | Login with verified `email` (or username) and `password` |
| POST | `/api/auth/email/recovery/request` | None | Send recovery OTP if email belongs to a verified account; response intentionally generic |
| POST | `/api/auth/email/recovery/complete` | None | body: `email, otp, newPassword`; rotates the native token and revokes active native devices |
| POST | `/api/auth/native-session` | JWT | Create/reuse the Android native device session; body: `deviceId, deviceName` |
| POST | `/api/auth/email/upgrade/request` | Native device | Attach a verified email/password to the currently signed-in guest account; body: `email, password` |
| POST | `/api/auth/email/upgrade/verify` | Native device | Verify OTP; preserves the existing user ID and server-side conversation IDs |
| GET | `/api/auth/account` | JWT | Return own account summary, including verified email status |
| GET/PATCH | `/api/me` | JWT | Get/update own profile |

OTP policy: 6 numeric digits, 10-minute validity, one-time use, maximum five verification attempts, and at least 60 seconds between OTP requests of the same purpose. OTP hashes are stored rather than plaintext. SMTP must be configured; no OTP is exposed in HTTP responses. Password recovery increments the account auth version, invalidating previously issued JWTs and revoking active native-device sessions.

Existing guest accounts remain valid. To make a guest account recoverable, call the upgrade request/verify endpoints using the guest device authorization header. The user ID does not change.

## Contacts and conversations

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/users?q=<exact-id-or-username>` | JWT | Exact account lookup only; no directory or prefix search |
| GET/POST | `/api/contacts` | JWT | List contacts / add by `userId` or exact `username` |
| DELETE | `/api/contacts/:userId` | JWT | Remove own contact |
| GET | `/api/conversations` | JWT | List conversations the user belongs to |
| POST | `/api/conversations/direct` | JWT | Create/open direct conversation; body: `userId` |
| GET | `/api/conversations/:id/messages` | JWT | Page messages; query `limit`, `after`, `before` |
| POST | `/api/conversations/:id/messages` | JWT | Send message: `text`, `type`, optional `mediaId`, `payload`, `replyTo` |
| POST | `/api/conversations/:id/typing` | JWT | Send typing state |

Socket.IO is available at `/socket.io`. Connect with `io({auth:{token}})`, then emit `join` with a conversation ID. The server verifies membership before joining the room. Events include `message:new`, `message:hidden`, `typing`, `messages:read`, and call signaling events.

## Group invites

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/groups/:id/invites` | JWT | Admin/owner creates invite; body: `expiresHours` (1–720), `maxUses` (0 = unlimited) |
| GET | `/api/group-invites/:code` | JWT | Preview invite and group metadata |
| POST | `/api/group-invites/:code/join` | JWT | Join group using invite code |
| DELETE | `/api/groups/:id/invites/:inviteId` | JWT | Revoke invite (owner/admin only) |
| POST | `/api/native/groups/:id/invites` | Native device | Android-native equivalent of invite creation; body matches above |
| POST | `/api/native/group-invites/:code/join` | Native device | Join a group from an invite link |

Raw invite codes are returned once. The database stores only the SHA-256 hash.

## Media

`POST /api/media/upload` accepts raw bytes with `Content-Type: application/octet-stream`, plus `X-Content-Type` and URL-encoded `X-File-Name` headers. `GET /api/media/:id` returns media only to its owner or a user with access through a conversation. The allowlist is intentionally conservative.

## Reports and moderation

`POST /api/reports` requires `targetUserId`, `category`, and `reason`; optional `messageId` must refer to a message the reporter can access. When supplied, only that message's relevant text is attached as evidence. No developer or moderator receives covert access to private conversation histories.

Categories: `scam`, `fake`, `impersonation`, `spam`, `harassment`, `suspicious_link`, `illegal_content`, `other`.

Admins use `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`, and `PATCH /api/admin/users/:id/tags` to review reports and set controlled status tags (`verified`, `scam`, `fake`, `impersonation`, `spam`). Users can appeal with `POST /api/moderation/appeals`; admins can list/review via `/api/admin/appeals`. Tags must only be assigned after moderator review; reports alone do not auto-label an account.

The API stores `priority` and `dueAt` as triage targets. Scam, impersonation, illegal-content, and suspicious-link reports receive a 30-minute high-priority target; other reports receive a 24-hour target. These are operational targets for a staffed moderation team, not automatic guarantees made by software.

## E2EE device registry and opaque envelope transport

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/e2ee/devices` | JWT | Publish a bounded public-device bundle for the signed-in user's device. |
| GET | `/api/e2ee/bundles/:userId` | JWT | Fetch public bundles for an exact user ID. |
| DELETE | `/api/e2ee/devices/:deviceId` | JWT | Revoke the current user's public bundle for that device. |

The current `opaque-client-ciphertext-v1` envelope is a transport/storage boundary only. It validates shape and relays opaque bytes when a client supplies them. The Android and Web clients in this bundle do **not** yet run a production Signal Protocol session, Double Ratchet, attachment-key flow, or verified key lifecycle. Do not advertise E2EE as active.

## Group calling with SFU

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/conversations/:id/group-calls` | JWT | Create or join a group call; body: `{type: "audio"|"video"}`. |
| GET | `/api/conversations/:id/group-calls/current` | JWT | Return active call metadata for an authorized group member. |
| POST | `/api/group-calls/:id/token` | JWT | Mint a short-lived LiveKit participant token. |
| POST | `/api/group-calls/:id/leave` | JWT | Leave the active call. |
| POST | `/api/group-calls/:id/end` | JWT, host/admin | End the room for all participants. |

Configure `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and optionally `LIVEKIT_ROOM_TTL_SECONDS`. Android joins from the group chat's More menu; Web joins from the group-call control. Audio/video media runs through the configured LiveKit SFU; signaling and token endpoints alone are not a working SFU deployment.

## Bot API

Bot authentication uses the bot token in the Authorization header. See [`../sdk/rka-chat-bot/README.md`](../sdk/rka-chat-bot/README.md) and the sample in `../sdk/rka-chat-bot/templates/`.

- `GET /api/bot/v1/me`
- `GET /api/bot/v1/schema` — versioned RKA message types and capability flags
- `GET /api/bot/v1/updates?offset=<update-id>&limit=1..100`
- `POST /api/bot/v1/sendMessage` with `chat_id, text`
- `POST /api/bot/v1/media` raw file upload
- `POST /api/bot/v1/sendMedia` with `chat_id, media_id, type, caption` (legacy media flow)
- `POST /api/bot/v1/sendStructuredMessage` with `chat_id, type, payload` (shared message validator; consult `/api/bot/v1/schema`)
- `GET /api/bot/v1/media/:id`

## QR Web device pairing

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/link/qr` | None, rate-limited | Generate QR data URL from a short-lived pairing code. |
| POST | `/api/auth/native-exchange` | Approved native device credential | Exchange `Bearer <uid>:<nativeToken>:<deviceId>` for a browser JWT after explicit QR approval. |

The browser first opens `/native` and sends `link_request`. The authenticated Android app scans and explicitly approves the code. See `QR-WEB-PAIRING.md`.

## Live location

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/api/conversations/:id/live-locations` | JWT | List active shares in a conversation. |
| POST | `/api/conversations/:id/live-locations` | JWT | Start a live share; body includes `durationMinutes` (5–480) and coordinates in `payload`. |
| PATCH | `/api/live-locations/:id` | JWT, owner | Update coordinates. |
| POST | `/api/live-locations/:id/stop` | JWT, owner | Stop sharing. |

## Link preview

`GET /api/link-preview?url=<encoded>` fetches limited metadata from public HTTPS sites using SSRF protections. Authenticated and rate-limited. See `LIVE-LOCATION-AND-LINK-PREVIEW.md`.

## Bot webhook

- `POST /api/bot/v1/setWebhook` with `{url}` to enable, or empty URL to disable.
- `GET /api/bot/v1/webhook` returns configuration status.
- Updates are signed with HMAC-SHA256 in `X-RKA-Signature`; see `BOT-WEBHOOKS.md`.

## Web client

`/web/` is the browser chat client using email/OTP account auth, the same REST API, and authenticated Socket.IO events. It supports contact lookup, direct chat, text, image/file upload, PDF and link preview, one-time/live geolocation sharing, account profile decoration, reporting, invite-link joining, QR device pairing, one-to-one WebRTC calls with video screen sharing, LiveKit group calls, and bot marketplace/inline-result UI. It is not feature-complete parity with commercial messaging products.


## Browser WebRTC calls (v2.2)

- `GET /api/calls/ice` — authenticated per-user ICE configuration; returns STUN/TURN server list with ephemeral TURN credentials when configured.
- `GET /api/calls/:id` — read call state for a participant/initiator.
- `POST /api/calls` — create a one-to-one audio/video call for a direct conversation (`conversationId`, `type: audio|video`). Group calls are rejected; ringing invitations expire after 45 seconds and call starts are rate-limited.
- `POST /api/calls/:id/answer` — accept or reject an incoming call.
- `POST /api/calls/:id/signal` — authenticated REST signaling fallback. Socket.IO events `call:signal`, `call:invite`, `call:state`, and `call:ended` are used by the Web Client.
- `POST /api/calls/:id/end` — end a call.


## Interactive rich-message actions (v2.7.7)

All actions require an authenticated user who is a member of the message conversation.

- `GET /api/messages/:id/interaction` — returns the caller's own state plus public aggregate counts for a poll/event, or the caller's own form submission state.
- `POST /api/messages/:id/poll-votes` — body: `{ "optionIndexes": [0] }`; use multiple indexes only when the poll has `allowMultiple: true`. A new vote replaces the caller's previous vote.
- `POST /api/messages/:id/event-rsvp` — body: `{ "status": "going" | "maybe" | "declined" }`; one current RSVP per user.
- `POST /api/messages/:id/form-responses` — body: `{ "answers": { "field_id": "value" } }`; one submission per user. Required fields, email, numeric/date formats and select options are validated.

Successful actions are persisted before a `message:interaction` Socket.IO event is broadcast to the conversation. Respondent identities and individual form answers are not included in that broadcast.


### Rich cards, quizzes, shared tasks and catalog orders

`GET /api/messages/:id/interaction` returns the authenticated member’s own state plus data visible to the conversation. `POST /api/messages/:id/actions` accepts one of these JSON body forms:

```json
{ "action": "button", "cardId": "card_1", "actionId": "confirm" }
{ "action": "select_card", "cardId": "card_1" }
{ "action": "quiz_submit", "answers": [1, 0] }
{ "action": "task_add", "text": "Review desain" }
{ "action": "task_toggle", "index": 0 }
{ "action": "task_assign", "index": 0, "userId": "member-id" }
{ "action": "task_close" }
{ "action": "cart_add", "productId": "sku-1", "quantity": 2 }
{ "action": "cart_remove", "productId": "sku-1" }
{ "action": "order_create" }
{ "action": "order_status", "orderId": "ord_...", "status": "diterima" }
```

Allowed order transitions are seller `baru → diterima/ditolak → dikirim → selesai` and buyer `baru → batal`. The server calculates totals from catalog prices; a submitted client price is ignored. Successful mutations persist before `message:interaction` is broadcast to the conversation.


## Client message compatibility (v3.9.5)

- Send `X-RKA-Client-Version: 395` with REST requests.
- Include `clientVersionCode: 395` in Socket.IO handshake auth together with the user token.
- Native `/native` handshake advertises its installed `versionCode` in the `v` field (395 for this release).
- The server sends a text fallback for rich message families whose minimum client code is higher than the receiver's advertised code. This is a delivery projection only; the stored payload is preserved and is returned when an upgraded client reloads history.
- Current public Bot API registry: 168 sendable message types, plus two bot action endpoints. See `/developers/message-schema.json` for all status classes. See `/developers/message-schema.json` for the machine-readable schema.


## Authenticated domain actions (v3.9.5)

These routes require the signed-in user session; they are not generic Bot API sends:

- `POST /api/messages/:id/pin` — pin a visible, non-deleted, non-view-once, non-encrypted message.
- `DELETE /api/messages/:id/pin` — remove a pin.
- `GET /api/conversations/:id/pins` — list pinned messages for a conversation member.
- `POST /api/statuses/:id/like` — toggle a story/status like.
- `PATCH /api/conversations/:id/settings` — update supported conversation settings, including disappearing-message timer.
- `PATCH /api/conversations/:id/group` — update group details; group owner/admin required.
- `POST /api/workspaces/:workspaceId/join` — join a public workspace immediately or create an idempotent pending membership request according to its join policy.

Group pin changes require owner/admin permission and a maximum of three pinned messages applies per conversation. Do not pin deleted, view-once, view-once-text, or encrypted messages. `pin_event` is generated by the server after a successful pin action and is not a client-authored message type.

## Developer extension cards (v3.9.5)

`generic_extension` accepts a bounded declarative component tree. Allowed components are `heading`, `text`, `badge`, `key_value`, `list`, `code`, `quote`, and `divider`. Namespace, schema version, component count, text size, code size, and total payload are validated. HTML, scripts, iframes, network calls, and executable plugin code are not accepted. Use `ctx.replyWithExtension(payload)` or HAWIYA `new Extension(transport, namespace, title)` to construct these cards.

New WAProto-inspired public card types in 3.9.3: `call_log_message` (informational only), `status_add_yours_message`, `status_notification_message`, `status_sticker_interaction_message`, `request_location_update_message` (cancel-only; no coordinates), `media_annotation_card`, and `video_end_card`.
