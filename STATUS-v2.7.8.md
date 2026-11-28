# Status v2.7.8

| Area | Status |
|---|---|
| Rich card / carousel | Server-declared action IDs; callbacks, HTTPS links, copy and reply actions; persisted selection/counters |
| Poll / event / form | Vote and RSVP shared state; private form responses per participant |
| Quiz / survey / feedback | Server validation; private participant answers/scores/comments; aggregate counts only |
| Reminder | Per-member acknowledgement and snooze state; no scheduled push delivery claimed |
| Task / checklist | Shared add/toggle/assignment and creator-only delete/close |
| Catalog / order | Per-user carts, payload-defined prices, buyer/seller role transitions; no payment gateway |
| Media | Album/file-bundle ownership and message-scoped access checks; Web/native media rendering |
| Code / table / map / rich-text / link preview | Dedicated Web and Android composer/renderer paths; payload validation added |
| Form response privacy | Direct and nested public sends rejected; private response endpoint remains per member |
| Backend syntax check | Passed |
| Backend unit tests | 58/58 passed |
| Two-account live staging | Not verified: no staging server attached; default localhost connection failed |
| Android Gradle build | Not verified: Gradle 8.13 distribution DNS resolution failed |

## Remaining production gates

Payment processing; reminder push scheduling; E2EE/key exchange; live-location streams; WebRTC media transport with TURN/SFU; device/history sync; full server authorization for role-specific group/channel announcements/invites; and live Android-Web two-account tests on staging. Internal Proto control-plane messages remain unavailable as public chat messages by design.
