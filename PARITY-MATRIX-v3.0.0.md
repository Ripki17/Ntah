# Android / Web / Backend parity — v3.0.0

| Fitur | Backend | Web | Android | Catatan |
|---|---|---|---|---|
| Scheduled + recurring | Ya | Ya | Ya | Daily/weekly/monthly, bounded |
| Edit history | Ya | Ya | Ya | Plain text only; encrypted/view-once excluded |
| Multiple pinned messages | Ya | Ya | Ya | Group role restrictions |
| Chat folders + unread | Ya | Ya | Ya | Conversation preferences |
| Forward privacy | Ya | Ya | Ya | Attributed/copy + caption option |
| Synced drafts | Ya | Ya | Ya | Server-backed; legacy local draft fallback remains |
| Voice transcription | Ya | Ya | Ya | Manual always; automatic provider configured separately |
| Public `@handle` | Ya | Ya | Ya | Profile visibility honored |
| Mutual groups/contacts | Ya | Ya | Ya | Visibility/privacy policy applied |
| Channel discovery | Ya | Ya | Ya | Public channel list/join |
| Events/calendar/RSVP | Ya | Ya | Ya | Android event creation has a simpler default time flow |
| Live audio room | LiveKit adapter | Existing workspace voice UI | Existing workspace/Stage voice UI | Requires LiveKit + TURN |
| Sticker creator/packs | Ya | Studio + chat picker | Media Studio + chat picker | FFmpeg/libwebp conversion on server |
| GIF search | Tenor adapter | Studio | Studio | `TENOR_API_KEY` |
| GIF maker | FFmpeg | Studio | Studio | Max 12 sec |
| Video trim | FFmpeg | Studio | Studio | Max 60 sec |
| Audio trim | FFmpeg | Studio | Studio | Max 600 sec |
| Album management | Ya | Ya | Ya | Sender-managed 1–10 items |
| Document preview/version | Ya | Ya | Ya | Android external viewer; no universal Office renderer |

## Verification status

- Backend routes and client JS: syntax checks pass.
- Backend behavior: 129 unit tests pass.
- HAWIYA native runtime: 10 tests pass.
- Android XML: 145 files parse.
- Android Kotlin build: not verified (Gradle distribution download blocked by DNS).
- Two-account device/Web staging: not executed.
