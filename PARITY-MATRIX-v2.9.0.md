# R,K,A CHAT v2.9.0 — Client and infrastructure parity

| Area | Backend/API | Web | Android | Verified status |
|---|---|---|---|---|
| Account sessions | Session issue/check/revoke, expiry and audit | Session list, individual revoke, logout-all | Native token/device revoke API retained | Backend unit tests pass; live test not run |
| Linked devices | Device list, per-device revoke, push cleanup, native socket disconnect | Device inventory + revoke controls | Existing native device management retained | Integration harness expanded; staging not run |
| Native media upload | Owner-scoped 2 MiB chunk sessions, ordered chunks, resume, complete and cleanup | Existing `/api/media/uploads/*` flow | Updated `Net.uploadFile` uses native chunk endpoints | Unit/policy tests pass; device test not run |
| Rich albums / file bundles | Shared message/media access policy | Existing album/file bundle sender | Existing gallery album path now uploads in chunks | Device/Web interoperability not run |
| E2EE directory | Public bundle registry, OTK claim, rate limit, consumed-key preservation | No complete Signal client session | No complete Signal client session | Server primitives only; NOT E2EE |
| RKA Inbox, threads, drafts, search | Account-scoped REST APIs | Inbox/thread/search/draft UI | Inbox/thread/search/draft entry points from v2.8.3 | Backend tests; staging pending |
| Communities / AutoMod | Workspace membership, events, moderation queue and rules | Existing community UI | Existing native group/workspace support, parity varies | Existing automated tests; not all UI flows certified |
| Stage / group voice | Permissions and LiveKit integration points | LiveKit client/controls | LiveKit SDK and group call entry points | Requires external SFU and real-device tests |
| Push | Persistent FCM queue and single worker | Web push/browser permissions vary | FCM client registration/configuration | Requires Firebase service account + real device |
| Bot / HAWIYA | Bot API, pairing, webhook/polling and scopes | Bot marketplace / inline UI | Bot-related UI from previous versions | HAWIYA 10/10 mocked tests; DM focused |
| Payments | Catalog and order state only | Catalog interactions | Native rich order interactions | No provider/payment settlement |
| PostgreSQL | JSONB snapshot bridge, advisory single writer | Uses shared backend | Uses shared backend | Not normalized relational schema |
| Mini Apps | No secure Mini Apps runtime | No sandboxed embedded app runtime | No native Mini Apps runtime | Not implemented |

## Release gate

A feature is not considered production complete until it passes the two-account Android–Web staging harness, Android release compilation/signing, FCM delivery checks where applicable, and real-device/network checks for media/calls. `BUILD-VALIDATION-v2.9.0.md` records which gates were unavailable in this run.
