# HAWIYA → R,K,A CHAT Native Compatibility Matrix

This matrix distinguishes code retained from features verified by the native adapter. A plugin file being present does not mean its full legacy platform behavior has been ported.

| Area | Native status | Notes |
|---|---|---|
| Bot identity + one-time pairing | Implemented | Bot Saya code, 10-minute expiry, single use, token rotation |
| Authentication storage | Implemented | AES-256-GCM token vault; persistent volume required |
| Private DM update polling | Implemented | Bot API update polling with persistent offset |
| Text, quote metadata | Implemented | Includes quoted sender/text/type/media ID |
| Image/video/audio/document/sticker | Adapter implemented | Upload/download through RKA Bot API; validate each plugin's MIME/caption assumptions |
| Rich card, interactive actions, carousel | Adapter implemented | Keeps RKA semantic message types |
| AI plugins | Partial | Existing providers retained; requires valid provider keys and payload compatibility |
| Downloader plugins | Partial | External provider/network dependencies; media outputs pass through native transport |
| Maker/canvas/sticker plugins | Partial | Native media send available; individual generators still need runtime validation |
| Personal games and quizzes | Partial | One-to-one sessions may work; live/WA-specific interactions need per-game validation |
| Local economy | Partial | Uses local JSON state; user IDs now come from RKA account IDs |
| Group moderation / group-only commands | Unsupported | RKA Bot API currently provides private DM updates only |
| Community/channel administration | Unsupported | Needs dedicated native Bot API permissions and update events |
| WhatsApp number/JID/contact utilities | Unsupported | No phone-number/JID mapping in this runtime |
| WhatsApp status/newsletter operations | Unsupported | No matching native endpoint |
| Broadcast / mass send | Disabled | Unsolicited mass outreach blocked |
| Remote plugin install / file mutation | Disabled | Prevents chat-triggered server code modification |
| JavaScript / shell execution | Disabled | No arbitrary command execution from chat |
| View-once bypass / recovery | Disabled | Not migrated |
| Gambling / slot / betting | Disabled | Not included in native bot release |

## Conversion policy

- Compatible command logic is retained and adapted to RKA user IDs, private chat IDs, media APIs and Rich payloads.
- A feature requiring unsupported platform primitives must fail with an explicit “not supported by native RKA Bot API” response; it must not fabricate JIDs or remote actions.
- Internal system events remain internal and are not emitted as public Rich bubbles.
- Group Bot API support is a separate backend milestone and is not enabled by setting an environment variable.


## Public message registry v3.4.0

HAWIYA v1.12.0 now reads all 168 public sendable message types from `lib/rka-message-types.json`; the full repository test compares this exact set with `backend/lib/message-types.js`. Schema-only, internal and server-only types remain excluded from public bot sends.
