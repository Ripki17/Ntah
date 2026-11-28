# R,K,A CHAT v3.0.8 — Liquid Glass UI & Call Reliability

## Highlights
- Unified iOS-inspired Liquid Glass visual language across the Android chat list, reusable Android surfaces, auth/recovery, community/discovery/media pages, call screens, and Web client.
- Reworked native group-call screen with glass surfaces, accessible status and retry controls, participant layout, and audio-only camera control suppression.
- Replaced raw Android LiveKit/TLS exception text with user-safe issue categories and actionable administrator guidance.
- Web group-call failure messages now sanitize certificate, DNS/network and missing-SFU errors rather than exposing raw stack/provider details.
- Backend validates `LIVEKIT_URL`: requires `wss://`, rejects malformed URLs, credentials/query/fragment and common placeholder hosts.
- Explicit operator documentation explains hostname/SAN certificate requirements. TLS verification remains enabled.
- Android app versionCode 308 / versionName 3.0.8.

## Important
The source change cannot repair a currently deployed LiveKit TLS certificate or backend `.env` automatically. Configure `LIVEKIT_URL` to a real WSS hostname and install a certificate whose SAN covers that exact hostname (or an applicable wildcard). Never use a trust-all certificate workaround.

## Validation
See `STATUS-v3.0.8.md`, `BUILD-VALIDATION-v3.0.8.md`, and `TEST-RESULTS-v3.0.8.md`. Android APK build and device-level LiveKit calls require external CI/server validation.
