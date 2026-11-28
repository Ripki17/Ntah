# R,K,A CHAT v2.8.2 — Conversation UX and Rich Experience

## Scope

This release focuses on making existing messaging capabilities easier to discover and more consistent between Android and Web. It is an incremental UX/parity release, not a claim that every screen or every Proto type has a bespoke renderer or production-grade implementation.

## Implemented in this release

### Android
- Added chat-list filter chips: All, Unread, Favorites, Groups.
- Added per-conversation actions for pin/unpin, mute/unmute, archive/unarchive, and favorite/unfavorite.
- Added remote preference synchronization so pin, mute, archive, favorite, and disappearing-message timer state are pulled from the same account-scoped API used by Web.
- Added adaptive bottom navigation behavior: the navigation surface moves away while scrolling down and returns while scrolling up.
- Added shared conversation theme selection, with the selected theme stored on the conversation and broadcast to members.
- Unified disappearing-message timer choices with the server-supported values: off, 1 hour, 1 day, 7 days, and 30 days.
- Preserved the existing device-authenticated chat-lock implementation; this is local device protection, not end-to-end encrypted chat storage.
- Added/expanded structured Android render paths for status replies/mentions, channel/group/community cards, profile cards, bot cards, shipment/invoice/payment information, poll results, and button/list replies. Existing specialized renderers for polls, events, forms, tasks, cards, quiz, surveys, reminders, catalog/order, albums, bundles, code, tables, maps, LaTeX, link previews, and rich text remain in place.

### Web
- Added chat filters: All, Unread, Favorites, Groups, and Archived.
- Added visible per-chat action control and context actions for favorite, pin, mute, archive, and related preferences.
- Added unread badge and pinned/favorite state presentation in the chat list.
- Added shared chat-theme selection backed by the conversation settings API.
- Added a fullscreen Story viewer with image/video presentation, progress indicator, timed advance, and close handling.
- Added responsive styling for chat list, header, composer, bubbles, Rich cards, filters, and Story viewing, including reduced-motion handling.

### Backend
- Added account-scoped conversation preference storage and validation for archived, favorite, pinned, muted, and approved theme values.
- Added `GET/PUT /api/conversations/:id/preferences`.
- Added `PATCH /api/conversations/:id/settings` for shared conversation theme and disappearing-message duration.
- Emits `conversation:updated` to members when shared settings change.
- Exposes per-user preferences and unread counts in public conversation payloads.

## Existing capabilities reused rather than newly introduced

The source already contained Android media viewer, status editor/viewing components, sticker picker, voice-note recording/playback, group call entry points, message selection/context actions, and multiple Rich message renderers. v2.8.2 integrates/reuses these where applicable; it does not claim to have invented all of them in this release.

## Known limitations

- Android build has not been confirmed: Gradle 8.13 distribution download fails in this environment with `UnknownHostException: services.gradle.org`. No APK is included.
- Android chat list uses a local SQLite cache and periodically reconciles preferences from the server; a live two-account staging test is still required.
- Android chat filters currently expose All, Unread, Favorites, and Groups; Archived is opened through the chat-list menu. Web exposes Archived as a direct filter.
- Android chat-lock remains device-local. There is no server-side hidden-chat lock or E2EE implementation implied by this feature.
- Android uses specialized renderers for supported structured message families and a structured fallback for other public types. This is not a bespoke interactive UI for every public Proto type.
- Story viewer received a Web fullscreen experience. Story media editing, Dual Camera, audio stickers, and full Story editor parity remain future work.
- Video Note capture and a complete multi-item media album send workflow are not certified by this release.
- Android/Web parity remains partial until a two-account staging run verifies all interactions, reconnect behavior, notifications, and media playback.
- E2EE production, secure cloud backup, payment settlement, real TURN/SFU call tests, and production FCM delivery remain separate workstreams.

## Validation

- `backend`: `npm run check` — passed.
- `backend`: `npm run test:unit` — 97/97 passed.
- Android layout XML parse: `fragment_list.xml`, `item_chat.xml`, `activity_main.xml`, `activity_chat.xml` — passed.
- Android Gradle compile: not completed because the Gradle distribution host could not be resolved from this environment.
- Live Android/Web staging: not run.
