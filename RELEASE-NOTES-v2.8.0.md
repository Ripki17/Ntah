# R,K,A CHAT v2.8.0 — Historical Rich Message milestone (superseded)

This document is retained only as a historical record of the initial unified Rich Message and composer work. Its HAWIYA deployment section described an incorrect WhatsApp/relay direction and is superseded by v2.8.1.

## Shared Rich Message contract

- Added the `rka.rich.v1` presentation envelope to REST message creation, native WebSocket delivery, Web realtime events, and legacy-message normalization.
- Preserved the semantic message `type` and Proto payload; poll, location, media, Story, commerce, and community records are not flattened into generic text.
- Internal protocol records such as receipts, key distribution, sync cursors, device/history sync, call control, and security events remain outside public chat bubbles.
- Original catalog at this milestone: 135 entries — 77 public sendable, 40 schema-only, 17 internal, and one server-only.

## Composer

- Consolidated the Web composer behind a plus/attach action sheet with grouped actions.
- Android attachment sheet uses grouped media, interaction, productivity, and message-tool sections.

## HAWIYA correction

Do not deploy any v2.8.0 HAWIYA/WhatsApp bridge package. The correct conversion is the native R,K,A CHAT Bot API runtime included from v2.8.1 onward. See `RELEASE-NOTES-v2.8.1-NATIVE-HAWIYA.md` and `DEPLOY-QUICKSTART-v2.8.1.md`.
