# R,K,A CHAT v3.1.2 — Backend startup hotfix

## Issue fixed

The backend registered `registerExtendedPlatformRoutes()` before `MAX_UPLOAD_BYTES` had been initialized. Because the value was passed directly (not through a deferred callback), Node.js raised:

`ReferenceError: Cannot access 'MAX_UPLOAD_BYTES' before initialization`

That stopped the process during module loading, before the HTTP server could listen.

## Changes

- Moved `MEDIA_DIR` initialization and creation before route registration.
- Moved the bounded `MAX_UPLOAD_BYTES` initialization before route registration.
- Kept the existing upload policy: minimum 1 MiB, maximum 100 MiB, default 25 MiB.
- Added a 25 MiB fallback if `MAX_UPLOAD_BYTES` is set to a non-numeric value.
- Made `settings.maxUploadBytes` use the same effective value as upload routes.
- Added a regression test for declaration order.
- Kept existing backup database and media files in `backend/data` unchanged.
- Did not apply `npm audit fix --force`; that command can introduce unrelated breaking dependency changes and is not the cause of this startup crash.

## Validation

- `node --check server.js` — PASS
- `npm run check` — PASS
- `npm run test:unit` — PASS (144 tests)
- Static startup-order regression check — PASS

The environment used to prepare this archive did not contain installed backend dependencies, so a full live `node server.js` boot was not performed here. Install dependencies in the panel/container first, then start the application.

## Deployment

1. Stop the current application.
2. Make a copy of the existing `backend/data` directory.
3. Replace the project source with this v3.1.2 archive, or replace only the `backend` directory using the backend-only archive.
4. Preserve the existing `.env` and set/verify `DATA_DIR`, `DB_DRIVER`, `JWT_SECRET`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` for the deployment.
5. Run `npm install` in the backend folder if dependencies are not already installed.
6. Start with `npm start`.

Do not use `npm audit fix --force` as a workaround for this ReferenceError.
