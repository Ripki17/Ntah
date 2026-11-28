# Status v2.7.7

| Area | Status |
|---|---|
| Rich card / carousel action IDs | Backend-resolved callbacks, HTTPS links, copy text, reply, selection state and action counts |
| Quiz | Server-scored submissions; participant count shared; individual scores/answers private per participant |
| Task / checklist | Shared add, toggle, assignment, delete and close rules with per-member state broadcast |
| Catalog / cart / order | Per-member carts, canonical server-side price, order history and role-checked status transitions |
| Album / file bundle | Embedded media ownership validation and recipient media-read access checks |
| Advanced media | Web video/GIF/audio/file render paths; Android native media playback/download paths and structured media bundle renderer |
| Native per-member rich state | Sanitized per-member snapshots; quiz answers and other users’ carts are not broadcast |
| Backend syntax check | Passed |
| Backend unit tests | 51/51 passed |
| Two-account Android–Web staging harness | Extended; not executed because no running staging server is attached to this workspace |
| Android Gradle build | Not verified: Gradle 8.13 download blocked by DNS/network (`services.gradle.org`) |

## Release gate

The source now includes shared interaction handling for the user-facing rich message families listed above. It does **not** activate every declaration in the protobuf catalog. Payment settlement, E2EE key flows, live-location sessions, WebRTC media transport, device/history synchronization, and dedicated workflows for remaining schema-only types still need independent implementation and security review.
