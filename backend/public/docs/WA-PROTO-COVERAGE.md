# WAProto feature coverage — R,K,A CHAT v3.9.3

Reference file bundled with this source: `protocol/third_party/wppconnect/WAProto.proto`. It is a community-maintained, reverse-engineered WhatsApp Web schema snapshot. R,K,A CHAT uses it only as a feature taxonomy and conceptual reference. RKA keeps its own JSON/protobuf contracts; it does not copy WhatsApp wire format, authentication, wire encryption, key distribution, call signaling, or device-sync protocol.

## Eight additional 3.9.3 sendable mappings

| WAProto field/concept | RKA public type | RKA behavior and boundary |
|---|---|---|
| `instantImageMessage` (field 135) | `instant_image_message` | Uses the normal owned-media image pipeline and renderer. |
| `instantVideoMessage` (field 140) | `instant_video_message` | Uses the normal owned-media video pipeline; recipient opens media on tap. |
| `groupMentionedMessage` (field 62) | `group_mention_card` | Visual list of display names and user IDs only; it does not ping users or alter group membership. |
| `botForwardedMessage` (field 104) | `bot_forwarded_card` | Shows bot attribution and a bounded summary; it does not import or execute forwarded content. |
| `newsletterAdminProfileMessage` (field 116) | `newsletter_admin_profile_card` | Public informational channel-admin profile; no privilege is granted. |
| `newsletterAdminInviteMessage` (field 78) | `newsletter_admin_invite_card` | Review/information card; it does not grant a channel role or accept an invite automatically. |
| `scheduledCallEditMessage` (field 65) | `scheduled_call_update_card` | Informational cancellation/reschedule notice; no call signaling is performed. |
| `eventCoverImage` (field 85) | `event_cover_card` | Event cover using media registered to the sender. |

In addition, poll options may include `mediaId`/`media_id` and `altText` so Web and Android can display a small thumbnail beside the option. The media ID must belong to the sender.

## Previously implemented message families

Previous releases include call-log summaries, Add Yours-style status prompts, status notifications, sticker/status interactions, cancel-only location-request updates, media annotation, video end cards, workflow/approval cards, code diff previews, transcription cards, collaborative canvas snapshots, automation recipe cards, music, motion photos, spoiler messages, poll snapshots, and other structured content. Their specialized APIs and behaviors remain subject to the registry and validators included in this source.

## Developer SDK

Node.js Bot SDK exposes helpers for every new 3.9.3 family: `replyWithInstantImage`, `replyWithInstantVideo`, `replyWithGroupMentionCard`, `replyWithBotForwardedCard`, `replyWithNewsletterAdminProfile`, `replyWithNewsletterAdminInvite`, `replyWithScheduledCallUpdate`, and `replyWithEventCover`. Bots can inspect current capabilities with `bot.getMessageSchema()` and send other allowed types through `ctx.replyWithStructuredMessage(type, payload, options)`.

`generic_extension` remains a validated declarative card contract with reverse-DNS namespace and bounded components: `heading`, `text`, `badge`, `key_value`, `list`, `code`, `quote`, and `divider`. It is not an arbitrary HTML/JavaScript runtime.

## Registry and compatibility

The 3.9.3 runtime registry exposes **166 sendable types from 220 schema definitions**: 166 sendable, 36 schema-only, 17 internal, and 1 server-only. Client build `393` advertises the 3.9.3 renderers. The backend retains each original message and sends a readable fallback to recipients advertising an older version; older clients do not receive a message renderer they do not support. After an upgrade, clients can render the stored original. HAWIYA's allowlist matches the backend at **166/166**.

## Deliberate exclusions

Control-plane and privileged protocol fields remain outside the public send API: E2EE key material, device/history synchronization, receipts, raw JIDs, call signaling, wallet/payment processing, presence, and unrestricted location tracking. A schema declaration in WAProto is not automatically a standalone user-facing message or a supported WhatsApp API operation. RKA implements its own payloads and APIs.
