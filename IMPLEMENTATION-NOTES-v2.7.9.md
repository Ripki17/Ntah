# Implementation notes — v2.7.9

## Why this is an implementation pass, not a “full proto” release

The source now has concrete runtime work for several gaps, but feature state is not equivalent to production readiness. A REST/WebSocket route, schema entry, or unit test alone cannot prove a working experience across Android, Web, backend, real push providers, media networks, or cryptographic lifecycle.

## Internal versus public protocol

Public chat messages are user-authored content such as text, media, stories, polls, rich cards, or `story_reply`. Receipt batches, acknowledgements, typing/presence, call SDP/ICE, history/device sync, key distribution, and encrypted envelopes are authenticated system events. They must not be exposed as generic user-postable message types.

## Next staging checks

1. Run two independent accounts on Android and Web; test typing start/stop, hidden last-seen/online, reconnect, and rate-limited typing.
2. Post image/video/text stories for `everyone`, `contacts`, and `only_me`; verify view, like, reply, delete, expiry, and block behavior across clients.
3. Pin/unpin and star/unstar messages as ordinary group members, admins, owners, and direct-chat members; verify state after reconnect and on a second device.
4. Join an approval-only workspace, approve/reject from a manager, remove an active member, and verify all tabs lose access immediately.
5. Configure FCM service account and device Firebase config; verify a real message/call/reminder push, preference changes, token rotation, revoked device, invalid token, transient provider failure, retry, and dead-job cleanup.
6. Configure TURN with ephemeral credentials and test direct calls across Wi-Fi/mobile data, symmetric NAT, background/foreground, audio-only/video, and reconnect. Both native and REST/Web ICE endpoints now share the same credential policy. Test group SFU reconnect separately.
7. Keep E2EE disabled as a production claim until a vetted protocol/library is integrated on each client and key lifecycle/recovery undergoes independent review.
8. Select a licensed payment provider and implement checkout, signed webhook verification, idempotency, reconciliation, refunds, and abuse/authorization controls before treating invoice/order state as paid.
