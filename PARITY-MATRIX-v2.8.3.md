# Android–Web parity matrix — v2.8.3

| Capability | Android | Web | Status |
|---|---|---|---|
| Personal Inbox | Inbox sheet, note creation, saved message, done/delete | Inbox dialog, notes/links/saved messages/files, done/delete | Core workflows implemented; staging pending |
| Save message | Message menu action | Message menu action | Implemented |
| Thread replies | View and send text replies | View, send, realtime updates | Android/Web behavior implemented; realtime parity pending |
| Message info | Native receipt/status details | Server-backed delivery info | Different views; parity partial |
| Advanced search | Current conversation, query/type/date | Global search with query/type/conversation/date filters | Search API shared; result navigation differs |
| Draft sync | Debounced server save/load | Debounced server save/load | Implemented; concurrency/reconnect pending |
| Album send | 2–10 images/videos through one Rich album | Multi-select photo album or mixed file bundle | Implemented; staging/media size QA pending |
| Resumable upload | Existing native upload path (not chunked) | 2 MiB resumable chunk API | Partial parity |
| Existing chat filters/preferences | Native filters/actions | Web filters/actions | v2.8.2 behavior preserved; staging pending |
| Stories | Existing native status workflows | Existing Web status flows and viewer | Partial; editor/viewer parity pending |
| Voice note | Native record/play | Existing Web audio path | Existing; cross-device QA pending |
| Video Note | Not certified | Not certified | Not complete |
| Rich Message | Native specialized renderers/fallback | Web Rich renderers | Partial; per-type QA required |
| FCM | Existing offline native push queue | Web notification path | Provider/device verification pending |
| Calls | Native WebRTC entry points | Browser WebRTC | ICE/TURN and network matrix pending |

## Required staging matrix
1. Two independent accounts, one group, one Android device and one browser session per account.
2. Save the same message from Android and Web; verify Inbox stays account-private and synced.
3. Reply to one thread from each client; reconnect one client and confirm thread history.
4. Save drafts on both clients, reopen from the other client, and verify last-write behavior is understood.
5. Search by text, type, sender, conversation, and date. Verify deleted/encrypted/view-once messages never appear.
6. Upload 1 file and multi-file albums; interrupt a chunk upload, retry, and verify ownership and cleanup.
7. Publish and view Stories, voice note and album in both directions.
8. Test push delivery with actual Firebase project credentials, real registered devices, app backgrounded and notification privacy enabled/disabled.
9. Run calls across Wi-Fi/mobile-data networks and verify TURN fallback, reconnect, audio route, and camera transitions.
