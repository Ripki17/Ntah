# R,K,A CHAT v3.9.1 — Rich Message Expansion & Version Compatibility

## Implemented in source
- Added six public message families inspired by WAProto: `spoiler_message`, `request_phone_number_message`, `request_location_message`, `newsletter_follower_invite_message`, `payment_reminder_message`, and `split_payment_summary_message`.
- Added bounded payload validation. Phone/location requests are opt-in prompts only; no automatic contact access or background location collection is performed.
- Payment reminder and split-payment summaries are informational cards only. They do not initiate or process transactions.
- Added Web and Android rich renderers for the eight workflow-rich v3.9.0 types and the six new v3.9.1 families.
- Added Node Bot SDK helpers for the new families and additional shortcuts for buttons, lists, interactive messages, product collections, shop storefronts, and scheduled calls.
- Added RKA protobuf enum values 175–180 and message fields 221–226. The RKA schema remains independently designed and is not byte-compatible with WhatsApp.
- Added per-recipient cross-version fallback. Client version code 391 receives the original message. Older or versionless clients receive a text fallback only in the delivery representation; stored message payload remains unchanged.
- Native WebSocket auth version, Socket.IO auth version, and REST `X-RKA-Client-Version` are used to select the correct representation.

## Compatibility behavior
- Current client: Android/Web 3.9.1 (`versionCode` 391 / `clientVersionCode` 391).
- Older clients: the 14 message families introduced/activated in the 3.9.0/3.9.1 work are displayed as a readable update-required notice.
- The original structured message remains persisted and becomes available after the recipient upgrades.
- Unknown message types and protocol/control-plane records are not made public-sendable by this update.

## Safety boundaries
- Spoiler reveal is a presentation behavior, not encryption.
- Approval cards are descriptive UI data; server-side authorization is required before any real action.
- Workflow and automation recipe cards never execute arbitrary code, shell, or external automation.
- Location and phone requests require the recipient to choose whether to share.
- Payment cards do not move money or claim payment completion.
