# Build validation — v3.2.0

## Verified in the source workspace
- HAWIYA Node test suite: 22/22 pass.
- HAWIYA JavaScript syntax check (`npm run check`): pass.
- Backend focused tests (AI assistant + admin route guards): 4/4 pass.
- Admin route registration/role-guard test: pass.
- Backend native protocol, assistant helper, admin route module, and new tests: `node --check` pass.
- Public message type parity: 77 backend sendable types exactly match 77 HAWIYA transport types; no missing or extra type.
- Inbound adapter smoke coverage: preserves exact type and payload for all 77 sendable types.
- Developer schema JSON regenerated directly from `publicMessageSchema()`; schema contains 135 types total (77 sendable, 40 schema-only, 17 internal, 1 server-only).
- Public Markdown docs and project archive Markdown files converted to HTML.
- Menu image converted to an actual JPEG (1200×697); `.menu` advertises 18 explicitly mapped native commands rather than legacy-only commands.
- OCR URL policy tests reject localhost/private/reserved targets and allow only HTTPS hosts resolving entirely to public IPs.
- Indonesian safety prompt/output checks added to both HAWIYA providers and the built-in assistant.
- Android Admin API audit: all 27 paths called by `MainActivity.kt` have matching backend route definitions.

## Not verified / external dependencies
- Full backend test suite was not executed because backend `node_modules` is not installed in the build workspace.
- Live AI provider availability, response shape, quotas, and third-party privacy terms were not verified from the deployed provider services.
- Admin/client APK Gradle builds were not completed in this run; no APK is included or claimed.
- No VPS deployment or service restart was performed.

## Deployment notes
1. Keep active `.env`, `backend/data`, and media directory backed up.
2. Deploy backend source first, install dependencies, and run `npm run check` plus `npm run test:unit`.
3. Deploy HAWIYA source to its own Pterodactyl server and preserve `data/runtime-state.json`, encrypted token vault, and `RKA_TOKEN_VAULT_SECRET`.
4. Build Android client/admin separately using the existing signing configuration and verify the admin role before using admin routes.
