# R,K,A CHAT v3.9.2 — WAProto Message Expansion & Developer Extensions

## Seven new sendable message families

| Type | Purpose | WAProto conceptual reference |
|---|---|---|
| `call_log_message` | Informational call history card | `Message.CallLogMessage` |
| `status_add_yours_message` | Add Yours-style prompt | `Message.statusAddYours` |
| `status_notification_message` | Status reshare/reply activity | `Message.StatusNotificationMessage` |
| `status_sticker_interaction_message` | Sticker reaction on a status | `Message.StatusStickerInteractionMessage` |
| `request_location_update_message` | Cancel-only location-request update | `Message.RequestLocationUpdateMessage` |
| `media_annotation_card` | Text/emoji/sticker media overlays | Nested `InteractiveAnnotation` pattern |
| `video_end_card` | Creator and caption card at video end | Nested `VideoEndCard` |

These are RKA-owned message types and payloads. They do not implement WhatsApp's signaling, JID handling, cryptography, or wire serialization. Call history is informational; location update supports cancellation only and does not transmit coordinates or enable tracking.

## Developer experience

- Promoted `generic_extension` into a validated public declarative card contract.
- Added backend Bot SDK helpers and HAWIYA helpers for the seven new types and `replyWithExtension`.
- Added HAWIYA `Extension` builder with `addHeading`, `addText`, `addBadge`, `addKeyValue`, `addList`, `addCode`, `addQuote`, and `addDivider`.
- Restricted extension components to a safe whitelist; arbitrary HTML/JavaScript, iframes, remote code and shell execution are not supported.
- Updated Android and Web renderers, message preview labels, developer schema JSON, RKA protobuf, and release documentation.
- Bumped client compatibility to version code `392`; 3.9.2-specific message families and expanded extension cards fall back to readable text for older clients, while the stored original remains intact.

## Registry

- 158 sendable message types / 212 schema definitions.
- HAWIYA allowlist parity: 158/158.
- Existing 3.9.1 types retain minimum client code 391; seven new types and enhanced generic extension require 392.
