# R,K,A CHAT v2.6.4 — Group capacity update

## Implemented
- Raised the group membership ceiling to 1,500 accounts, following the larger-group feature reported by WABetaInfo for WhatsApp Android and iOS (Nov 19, 2026).
- Applied the same limit to REST group creation, REST member additions, native WebSocket group creation, and native WebSocket member additions.
- Group invite joins now reject new members when the group is already full.
- Member-add operations reject an entire request if it would exceed the limit and return the remaining slot count on REST.
- Android app version metadata bumped to `versionCode 264` / `versionName 2.6.4`; backend package version bumped to 2.6.4.

## Not included in this revision
- Dual-camera capture (latest Android item dated Nov 24, 2026): requires CameraX multi-camera capability checks and real-device validation; not represented as implemented.
- Sticker-image reactions, synchronized chat themes, WhatsApp-hosted encrypted backup, and Zaps/Instants remain roadmap items.
- This group limit does not guarantee performance at 1,500 members. Load testing, pagination, notification fan-out, and database scaling are still required before production use at that scale.
