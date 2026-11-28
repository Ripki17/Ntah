# R,K,A CHAT v2.2.0 — continuation release

## Added in source
- Web QR device pairing: browser requests a one-time code over `/native`, renders a QR payload `rka-chat://link/<code>`, Android confirms the device, and browser exchanges its approved device credential for a JWT.
- Pairing code entropy increased to 64 bits (16 hex characters) and existing 120-second expiry/single-use behavior retained.
- Live location REST lifecycle: start, update, list, stop; owner-only updates/stops; per-conversation visibility; selectable 5-minute to 8-hour expiry. Web Client has separate one-time and live-location controls and browser watch-position updates no more than every 5 seconds.
- Server-generated Open Graph/Twitter metadata link preview with authenticated rate limiting, HTTPS-only URLs, DNS/IP private-range rejection, no redirects, HTML MIME allowlist, 512 KiB response cap, seven-second timeout and ten-minute cache.
- Bot webhook set/get/delete support, HMAC-SHA256 signatures, timestamp, public HTTPS URL validation, disabled redirects, five-second delivery timeout, and polling fallback on failure.
- Bot SDK `setWebhook`, `deleteWebhook`, and raw-body signature verification helper.
- Additional security and deployment documentation for QR pairing, live location, link-preview SSRF boundaries, bot webhooks, E2EE and PostgreSQL release gates.

## Validation boundary
- JavaScript syntax and unit-level helper checks are run when Node is available.
- Full server integration, DNS edge cases, SMTP, web socket QR pairing on real Android, browser geolocation permissions, webhook external delivery, APK Gradle compilation, and device crash QA remain deployment/staging checks.
- E2EE and PostgreSQL runtime are intentionally not claimed as implemented; see `backend/docs/E2EE-AND-POSTGRES-ROADMAP.md`.


## Additional Web calling update

- Direct one-to-one voice/video call UI in the Web Client.
- Incoming call accept/reject, microphone/camera controls, and video-call screen sharing.
- Authenticated per-user ICE configuration endpoint with short-lived TURN credentials when configured.
- Group Web calls remain unsupported; a TURN service is needed for difficult NAT/firewall conditions.

- Ringing call invitations expire after 45 seconds; call starts are rate-limited.
- Live-location sessions are marked ended and their message is updated by a server expiry sweeper; browser page close also sends a best-effort authenticated stop request.
