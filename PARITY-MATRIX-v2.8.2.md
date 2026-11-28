# Android–Web parity matrix — v2.8.2

| Capability | Android | Web | v2.8.2 status |
|---|---|---|---|
| Chat list | Native RecyclerView | DOM chat list | Existing, visually refined |
| Unread filter | Yes | Yes | Implemented |
| Favorites filter | Yes | Yes | Implemented, account-scoped preference sync |
| Groups filter | Yes | Yes | Implemented |
| Archived filter | Chat-list menu view | Direct filter | Partial UI difference |
| Pin/mute/archive/favorite | Chat row long-press actions | Visible row actions/context menu | Shared preference API; local live testing pending |
| Shared conversation theme | Theme chooser and PATCH settings | Theme chooser and PATCH settings | Implemented, staging sync pending |
| Disappearing messages | Timer sheet and PATCH settings | Existing Web workflow/API | Duration contract aligned; staging pending |
| Chat lock | Device authentication/local hidden list | No equivalent server lock | Android-only; not parity |
| Search | Local contacts/latest-message search + chat search | Existing message search and chat filtering | Partial; not unified full-text search |
| Rich Message | Specialized renderers + structured fallback | Rich type renderers/cards | Partial; type coverage needs per-type QA |
| Story viewer | Existing native status viewer | New fullscreen dialog viewer | Partial parity; no full editor parity |
| Story editor | Existing native authoring | Existing Web authoring | Needs feature-by-feature staging QA |
| Sticker picker | Existing native sticker sheet | Existing Web sticker flow | Existing; picker UX not fully unified |
| Voice note | Existing native recorder/player | Existing Web audio path | Needs cross-client playback QA |
| Video Note | Not certified | Not certified | Not complete |
| Albums | Renderer supports album payload | Web media renderer | Rendering present; capture/send parity incomplete |
| Media viewer | Native ViewerActivity | Browser media viewer | Partial; interaction differences remain |
| Push | Android FCM token path | Browser notifications path | Provider/device verification pending |
| Calls | Native WebRTC client | Browser WebRTC client | Signaling exists; real network/device matrix pending |

## Required staging tests
1. Use two independent user accounts and one group.
2. Toggle favorite, pin, mute, archive, shared theme, and disappearing timer from Android; verify Web reflects each state.
3. Repeat each action from Web; verify Android reflects it after refresh/reconnect.
4. Verify unread counts after receive/read on both clients.
5. Send every representative Rich family in both directions and compare renderer/actions.
6. Publish/view/reply to Story on Android and Web, including image and video media.
7. Exercise offline/reconnect during preference changes and media delivery.
8. Verify locked chats remain hidden on the device and do not imply server-side E2EE.
