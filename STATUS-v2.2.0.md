# R,K,A CHAT v2.2.0 — build & QA status

## Included in this source bundle

- Android Client, Android Admin, and self-hosted backend source are included together.
- v2.1 account/session isolation, email OTP account lifecycle, guest upgrade/recovery, backup/restore scripts, moderation/report APIs, bot SDK, group invite links, and updater configuration remain in the bundle.
- v2.2 additions include one-time QR Web pairing through explicit Android approval; server-managed live-location start/update/stop and expiry; safe server-side Open Graph previews with HTTPS-only URL validation and pinned public DNS resolution; signed bot webhooks with polling fallback; and one-to-one WebRTC voice/video calls in the Web Client with mic/camera controls and video screen sharing.
- Call invitations expire after 45 seconds, call starts are rate-limited, and signaling payloads have a size limit.
- Live-location sharing has an expiry sweeper and a best-effort authenticated stop request when the Web page is closed.

## Checks actually run in this build environment

- `npm run check` — passed. This is JavaScript syntax validation, not a server runtime test.
- `npm run test:unit` — passed: 4 tests for outbound URL safety and Open Graph parsing.
- ZIP integrity (`unzip -t`) — run on the final archive.

## Checks not completed

- `npm install` did not complete in this environment; no successful package install was recorded. Install dependencies on a staging host before running the service.
- Backend runtime, SMTP delivery, WebSocket QR pairing, bot webhook delivery, media storage, and end-to-end integration tests have not been executed here.
- Android Client and Admin Gradle builds, APK install/update, crash testing, and real-device permission tests have not been completed.
- Browser WebRTC calls/screen sharing have source implementation and syntax validation only; test with two real accounts, HTTPS, camera/mic permissions, and TURN configured.

## Explicitly not claimed as complete

- Application-wide E2EE for stored messages and attachments.
- PostgreSQL as the active runtime database (current storage remains single-process JSON).
- Group calling/SFU and complete call interoperability between Android and Web clients.
- Full Android live-location UI parity, bot inline mode, a full bot marketplace UI, Mini Apps, or complete WhatsApp/Telegram/Discord feature parity.
- A zero-crash guarantee. That requires repeatable device and staging QA before release.

## Deployment safety

Read `README.md` and `backend/README.md` before deployment. Use HTTPS/WSS, configure a strong `JWT_SECRET`, secure administrator credentials, configure SMTP for OTP, set a TURN service for calls that traverse restrictive NAT, and test backup restore on a staging data directory. Preserve the exact Android release signing key when distributing in-place updates.
