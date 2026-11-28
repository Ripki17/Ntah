# Status v2.7.0

Implemented in source:
- Web scheduled-message API for direct and group conversations, backed by the existing persistent native scheduler worker.
- Schedule ownership checks, pending-only cancellation, and 30-second-to-one-year timestamp bounds.
- Web scheduling dialog for plain-text messages.
- Authenticated, membership-scoped message search endpoint. Encrypted and view-once text content is excluded.
- Android version metadata 2.7.0 / versionCode 270.

Validation in this environment:
- `npm run check`: passed.
- `npm run test:unit`: 32/32 passed.
- Full integration test, browser multi-user QA, Android Gradle build, install/cold-start, and device camera/call tests: not run.

Important limits:
- Scheduled Web messages support plain text only; no media, E2EE envelope, or view-once content.
- Delivery depends on the backend process and existing scheduler worker staying alive under a process supervisor.
- Search is a server-side text search, not a full-text indexed search engine.
- E2EE production, encrypted backup recovery, Dual Camera, shared themes, and complete Android/Web parity are not implemented by this release.
