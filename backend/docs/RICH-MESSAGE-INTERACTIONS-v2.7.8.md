# R,K,A CHAT — Rich message interactions v2.7.8

## Shared action path

The REST and native transports call `backend/lib/rich-interactions.js`. The message payload defines the available actions and product data; clients submit action IDs or identifiers, not executable callbacks or prices. The server verifies membership, resolves the action against the message, checks roles/state, persists changes, then broadcasts a member-specific view.

- Web: `GET /api/messages/:id/interaction`, `POST /api/messages/:id/actions`, Socket.IO `message:interaction`.
- Android: native frames `rich_get` and `rich_act`, followed by a member-specific `rich` state frame.

## Rich card and carousel

A message payload contains `cards`, each with `id`, title, description, optional image and a list of action declarations. Root-level `actions` are also supported. Each action needs a stable `id`; supported action types are `callback`, `open_url`, `copy_text`, and `reply`. URL actions must be HTTPS and contain no embedded credentials. `singleUse: true` limits the action to one use per member. `select_card` persists the caller’s selected card; `actionCounts` is shared aggregate information.

## Quiz

Payload fields: `title`, `questions`; every question contains `prompt`, `options` (2–8) and a valid `correctIndex`. Submit with `quiz_submit` and an `answers` array. The server calculates the score. The participant sees their own score; other members see only the participant count. Retakes are disabled unless `allowRetake` is true.

## Task and checklist

Payload fields: `title`, `items` (1–50 string/object entries). Actions: `task_add`, `task_toggle`, `task_assign`, `task_delete`, and `task_close`. Every member can add/toggle/assign; only the message creator can delete items or close the checklist. Assignments must target a conversation member.

## Catalog and order

Payload fields: `products` (or a single `product`) with unique IDs, title/name and price. Actions: `cart_add`, `cart_remove`, `order_create`, and `order_status`. Carts are private per account. The server reads price from the catalog payload; client-submitted price values are ignored. Buyers cannot order their own catalog. Seller transitions: `baru → diterima` or `ditolak`, `diterima → dikirim`, `dikirim → selesai`. Buyer may cancel only while status is `baru`.

## Structured media

`album` accepts 2–10 media items and `file_bundle` 1–20. The sender must own every referenced upload. A recipient may read an embedded media item only through a message in a conversation they can access; existing hidden/deleted/view-once rules continue to apply. Web handles image/video/GIF/audio/document preview paths; Android handles native video/sticker/audio/file and album/file-bundle access using its media viewer/downloader.

## Privacy and runtime limits

Native rich-state reads and broadcasts use `nativeStateForMember`; raw `quizSubmissions`, `carts`, and per-user selection maps are not broadcast. The state store remains the project’s existing JSON/JSONB snapshot. This release does not implement payment settlement, E2EE key exchange, live-location sessions, camera/microphone WebRTC media transport, or all schema-only/control-plane message families.

## Verification

`npm run check` and `npm run test:unit` passed (51/51). The two-account integration harness (`tests/native-integration.mjs`) has been extended to exercise two native accounts plus one Web-style Socket.IO + REST session. It must be run against a disposable staging server; it was not run in the source workspace because no server was available. Android build could not be verified because Gradle 8.13 could not be downloaded in the workspace.


## v2.7.8 structured renderers and privacy boundary

Android and Web can author code blocks, tables, maps, rich text, and HTTPS link-preview cards. Android renders code with copy support, bounded tables, validated map links, formatted text spans, and HTTPS-only preview actions. The Web renderer already presents corresponding sections.

`form_response` is not a user-sendable envelope. Form answers are accepted only through the dedicated per-member response route and are returned only to the submitting member; public interaction broadcasts contain aggregate counts rather than answer values.

## Verification update

`npm run check` passed and `npm run test:unit` passed (58/58). An actual two-account staging run was attempted but could not connect: no backend was listening at the integration suite's default `127.0.0.1:3000`. Android Gradle compile was attempted but the wrapper could not resolve `services.gradle.org` to download Gradle 8.13. The added Android source therefore remains compile-unverified in this environment.
