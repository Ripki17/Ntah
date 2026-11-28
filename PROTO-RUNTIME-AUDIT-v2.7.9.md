# RKA CHAT Proto Runtime Audit — v2.7.9 audit pass

This audit distinguishes message schema declarations from existing runtime paths. It is not a claim that all protobuf entries are user features or fully implemented.

## Existing runtime paths observed in source (requires deployment/client verification)

- Live location: REST start/update/stop/expiry routes and native WebSocket counterparts; conversation broadcast exists. Remaining: production accuracy/privacy UX, foreground/background Android permissions, client UI parity and cross-device validation.
- Reactions: REST emoji and sticker reactions, native reaction handler; broadcast exists. Remaining: UI parity and consistency/load tests.
- Stories/status: status CRUD, view and like routes, expiry and views. Remaining: privacy/audience controls, media client parity, story reply/reaction and view events parity.
- Presence: native active/presence and last-seen routing exists. Remaining: Web client integration, privacy settings, throttling and reconnect behavior.
- Typing: schema only in audited catalog; implementation must be verified end-to-end before claiming support.
- Pin/star: starred message REST collection/delete; pin support needs route/client audit and group permission coverage.
- Channels: create/join/leave, posts, reactions, polls and pin post routes exist. Remaining: cross-client parity, admin events and robust moderation/permissions.
- Reminders: create/list/cancel and per-message reminder interaction exist. Push-token registration exists. Actual delivery scheduler, platform push providers, retry and notification permissions must be verified before claiming push delivery.
- Calls: individual call start/answer/signal/end and group-call room/token/leave/end routes exist. This is signaling/room integration, not proof of reliable WebRTC media. ICE configuration and media connectivity need staging devices and network testing.
- E2EE: envelope/device bundle validation and encrypted backup scaffolding exist. Not a production E2EE claim: key lifecycle, cryptographic protocol, multi-device, recovery, audit and interoperability are not independently verified.

## Schema families that are not ordinary public chat bubbles

Internal protocol/control, receipts, history/device sync, key distribution, encrypted envelopes, security events and call signaling should remain transport/service events with authentication, privacy and state-machine constraints—not generic public message types.

## Explicit gaps / needs implementation or verification

- Web typing/presence integration and configurable visibility/privacy controls.
- Story replies, reactions and media audience controls across Android/Web.
- Pin/unpin and starred-state cross-client synchronization audit.
- Push notification delivery scheduler, provider adapters, token lifecycle, retry, invalid-token cleanup and notification preferences.
- WebRTC media path: native/Web peer connection, TURN, ICE lifecycle, permissions, call state recovery and device/network matrix.
- E2EE production protocol and external security review; no promise of secure production cryptography from envelope validation alone.
- Payment/invoice/shipping messages are data/UI primitives only; no payment processor, escrow, or regulated payment workflow is enabled.
- Group/community membership requests, decisions, event moderation and channel admin event coverage need per-client audit.

## Verification performed for v2.7.8 source

- `npm run check`: passed.
- `npm run test:unit`: 58/58 passed.
- Android Gradle build: not verified (distribution download/DNS issue in prior build environment).
- Two-account Android/Web live test: not performed; no staging endpoint available in this runtime.
- WebRTC media, push provider delivery and production E2EE: not verified.
