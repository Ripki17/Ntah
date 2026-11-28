# R,K,A CHAT v2.3.0 — Liquid Glass, Stories & Streaks

## UI
- Android Client, Admin Android, and Web Client receive an iOS-inspired Liquid Glass visual treatment using translucent surfaces, soft highlights, rounded cards, and graceful non-blur fallbacks.
- Web glass styling uses `backdrop-filter` where supported; browsers without support retain opaque-enough fallback surfaces.

## Wallpaper
- Wallpaper import now applies EXIF orientation, is stored inside the active account folder, and avoids forced aspect-ratio distortion.
- Added three layout modes: center-crop, fit-whole-image, and stretch. The selected mode is stored in the active account preferences.

## Notifications
- Added Android system ringtone pickers for incoming message notifications and voice/video calls.
- Each selected message or call ringtone gets its own Android notification channel because Android notification-channel sound settings are immutable after channel creation. Existing conversations and call notification sounds remain separate.

## Stories with music cards
- Text stories can optionally attach a song title, artist, and HTTPS link.
- Supported link hosts: Apple Music, Spotify, YouTube Music, YouTube, and youtu.be.
- Stories show a music card that opens the selected music provider. R,K,A CHAT does not host, stream, or redistribute copyrighted music audio.
- Story metadata is stored locally and carried over the native sync payload and backend persistence.

## Chat streaks
- Direct conversations track mutual daily message activity. Both participants must send at least one message in a local day for that day to count as a completed streak day.
- Streak events are sent only to the two conversation members, are restored during authenticated sync, and shown in the chat header.
- Default streak timezone is `Asia/Jakarta` in the backend helper. Group chats and bot conversations are excluded.

## Upgrade / migration
- Android app versionCode is 230 and versionName is 2.3.0 for both apps.
- SQLite database is upgraded from version 8 to 9; the four story music columns are added non-destructively.
- Backend database adds `nativeStreaks` while preserving existing JSON database data.
- Keep the original app signing key when building an update for existing installations.

## Verification
- Run `npm install`, `npm run check`, `npm run test:unit`, and `npm run test:integration` in `backend/`.
- Build both Android projects with their original signing configuration.
- Test ringtone selection on Android 8+; Android stores sound behavior per notification channel, so users may also need to review Android notification settings if they previously customized the R,K,A CHAT channel.
- Run device tests for wallpaper EXIF rotation, all three scaling modes, text stories with/without music links, cross-device status sync, and the two-user streak state.
