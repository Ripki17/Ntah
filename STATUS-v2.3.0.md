# R,K,A CHAT v2.3.0 — implementation & QA status

## Included in this source bundle

- Liquid Glass-inspired interface treatments across Android Client, Admin Android, and Web Client. Web browsers use backdrop blur when supported; native Android uses layered translucent gradients, specular strokes, rounded surfaces, and elevation rather than expensive live background blur.
- Custom wallpaper import applies EXIF orientation, stores the file in the active account's private files directory, and offers center-crop, fit-whole-image, and stretch modes.
- Custom message and incoming voice/video-call ringtones use Android's ringtone picker. Each sound URI maps to a distinct notification channel because Android channel sound settings cannot be changed after channel creation. Users may also adjust the channel in Android system notification settings.
- Text stories accept optional track title, artist, and HTTPS links from Apple Music, Spotify, YouTube Music, YouTube, or youtu.be. Playback opens the provider link; the app does not stream or redistribute music audio.
- Mutual daily streaks in 1:1 chats. Both participants must send a message on the same Jakarta calendar day. Group and bot conversations are excluded. Streak state is restored during authenticated sync and broadcast only to the two participants.
- Android client/admin app versionCode 230 and versionName 2.3.0. SQLite migration v8→v9 adds story track metadata without dropping old rows.

## Checks completed in this environment

- `cd backend && npm run check`: PASS (JavaScript syntax checks).
- `cd backend && npm run test:unit`: PASS (9 tests, including streak timezone, mutual completion, consecutive-day logic, membership isolation, and sync restore state).
- XML well-formedness scan: PASS (all Android XML resources parsed successfully).
- ZIP and SHA-256 integrity: generated and verified after packaging.

## Checks not completed / blockers

- `backend/npm run test:integration`: NOT RUN TO COMPLETION. It exits because npm dependency `ws` is not installed in this environment (`ERR_MODULE_NOT_FOUND`). Run `npm install` in `backend/`, then repeat integration tests on a staging server.
- Android Gradle assemble: NOT RUN TO COMPLETION. The wrapper tried to download Gradle 8.13 from `services.gradle.org`, but DNS/network access is unavailable in this environment. No APK is included or claimed to be built.
- No physical-device or emulator smoke tests were possible here. Ringtone playback, picker compatibility, wallpaper rendering on different aspect ratios, story-link handoff, multi-device streak sync, and crash behavior still require device QA.

## Release cautions

- Keep the original Android signing key and increment versionCode for future releases.
- Back up production backend data before deployment; test restore on staging.
- This is a source update, not a verified production APK. Do not label it zero-crash until client/admin builds and device QA pass.
- Story music stores metadata and a provider link only; it does not include or host licensed music files.
