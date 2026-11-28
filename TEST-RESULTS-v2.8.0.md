# R,K,A CHAT v2.8.0 — Test Results

Date: 25 November 2026

## Passed
- `npm --prefix backend run check` — passed.
- `npm --prefix backend run test:unit` — 87 passed, 0 failed.
- `npm --prefix wa-hawiya test` — 7 passed, 0 failed.
- `node --check wa-hawiya/kurezamd.js` and syntax checks for bridge, SDK, dispatcher, backend, and Web JavaScript files — passed.
- `npm pack --dry-run --json` in `wa-hawiya/` — package manifest confirms the standalone SDK client and `.env.example` are included.
- ZIP archive integrity and SHA-256 checks are run when building the release archives.

## Not verified
- Android `assembleRelease`: attempted; Gradle wrapper failed before compilation because DNS lookup for `services.gradle.org` returned `UnknownHostException`. No APK is attached.
- Real Pterodactyl deployment, npm install on that host, real WhatsApp linked-device pairing, actual RKA bot token/API, and live two-account bridging were not run.
- WhatsApp command responses were not exercised against a real linked account.

## What the tests prove
- The RKA rich-envelope helper wraps all 77 public sendable schema types while retaining their semantic `kind`; it does not promote schema-only or internal control-plane records.
- Mock bridge tests cover one-time link, private-message filtering, unlink, view-once exclusion, rate/security policy, and standalone SDK bundling.
- The tests do not prove production uptime, WhatsApp account eligibility, or cross-device behavior.
