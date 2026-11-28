# R,K,A CHAT — Session/Privacy Hotfix

## Changes

1. Replaced global native user-profile bootstrap with a per-viewer allowlist derived from explicit contacts, shared conversations/groups, and related channel membership.
2. Exact ID/username lookup now persists the relationship in `db.contacts`; a leading `@` is accepted.
3. Profile and presence updates are sent only to accounts that can legitimately see the profile (added the account or share a relevant conversation/group/channel).
4. REST `/api/users` no longer exposes a global/prefix-searchable directory; it requires exact ID or username lookup.
5. Added an integration test for two unrelated new accounts not discovering one another until explicit ID lookup.

## Validation

- `npm run check` passes (`node --check` for server, native protocol, and bot SDK).
- Full integration tests require a configured staging deployment and `ALLOW_NATIVE_INTEGRATION_TESTS=yes`.
- Android assemble/runtime tests were not run as part of this backend-only hotfix.

## Not included yet

Email/password registration with OTP, email account recovery, cloud backup encryption, browser chat client, moderation workflow/SLA, expanded bot SDK/API, and Android UI changes. Keep a production database backup before deploying this hotfix.
