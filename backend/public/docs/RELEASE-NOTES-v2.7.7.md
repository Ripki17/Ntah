# R,K,A CHAT v2.7.7 — Rich Interaction and Cross-client Parity

## What changed

- Rich card/carousel actions are resolved against the message’s declared action IDs on the server. Supported actions are callback, HTTPS open URL, copy text, and reply; per-card selection and action counts are persisted.
- Quiz submissions are checked and scored on the backend. The submitter receives their own result; other participants receive only the participant count.
- Tasks/checklists support shared add, toggle, assignment, creator-only delete and creator-only close operations.
- Catalog/cart/order workflows keep carts per account, use canonical product prices from the message payload, prevent buyers from ordering their own catalog, and enforce seller/buyer order transitions.
- Android and Web use the same action engine and the same conversation broadcast. Web uses REST + Socket.IO; Android uses `/native` rich actions/state frames.
- Album/file-bundle sending verifies that embedded media belongs to the sender; recipient media access checks embedded references in the same conversation.
- Web rich order history styling was completed. Native card/quiz/catalog/order/media renderers consume the per-member state.
- Native `rich_get` and update broadcasts now use per-member sanitized state snapshots. This prevents quiz answer records and other users’ private shopping carts from being copied into another member’s frame.
- The two-account integration harness now combines two native accounts with a Web-style Socket.IO + REST session, and checks message:new, message:interaction, quiz privacy, checklist state, catalog/cart/order state, and embedded media access.

## Validation

- `npm run check`: passed, including the rich interaction module and cross-client integration harness syntax.
- `npm run test:unit`: passed, 51/51.
- Native/Web staging integration: harness prepared, but not run in this workspace because there is no active staging backend/database to connect to. It must be run against a dedicated staging deployment.
- Android build: not verified. `./gradlew assembleDebug` could not download Gradle 8.13 because `services.gradle.org` could not resolve in this environment.

## Staging integration test

Use Node.js 22+ (built-in WebSocket support) and a **dedicated empty staging server**, never production:

```bash
cd backend
ALLOW_NATIVE_INTEGRATION_TESTS=yes \
TEST_BASE_URL=https://staging.example.test \
npm run test:integration
```

Optional admin REST checks can be enabled by setting `TEST_ADMIN_USERNAME` and `TEST_ADMIN_PASSWORD`. The integration suite creates temporary accounts, messages, group/channel data and a bot, so use a disposable staging database. Remove/reset the test data after the run. A PASS for call signaling does not prove camera/microphone media transport; real WebRTC needs two physical/emulated devices and appropriate TURN/SFU configuration.

## Scope boundary

This release activates the listed interactive workflows; it is not full runtime parity for every protobuf declaration. Payment execution, E2EE key exchange and encryption, live location sessions, WebRTC media transport, device/history sync and other schema-only/internal families are separate projects and remain unclaimed.
