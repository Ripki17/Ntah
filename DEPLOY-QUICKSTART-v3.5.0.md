# Deploy Quickstart — R,K,A CHAT v3.5.0

1. Make a new backup of `.env`, `backend/data`, media storage, database and bot token vault.
2. Deploy backend v3.5.0 first. Keep the existing `.env` and database credentials.
3. Install production dependencies (`npm install --omit=dev`) and run `npm run check`.
4. Run `npm run test:unit` in a staging copy before production cutover.
5. Restart backend and verify `/api/health` and `https://YOUR_RKA_DOMAIN/developers/message-schema.json`.
6. Replace HAWIYA source in `/home/container` with v1.5.0. Preserve `RKA_CHAT_API`, `RKA_TOKEN_VAULT_SECRET`, and `data/rka-bot-token.enc`.
7. Run `npm install --omit=dev` in the HAWIYA directory, then `npm run check`, `npm test`, and `npm start`.
8. Build Android Client source using versionCode 350 / versionName 3.5.0 and your existing signing key. Build Admin separately only if required; this release doesn't change Admin functionality.

## Verify new message families

After backend deploy, check `/developers/message-schema.json` or `/api/bot/v1/schema` (depending on the client route) and confirm `music_message`, `motion_photo`, `sticker_annotation`, `question_message`, `question_response_message`, `status_question_answer_message`, `status_quoted_message`, and `poll_add_option_message` are listed with `status: sendable`.

Use test media uploaded by the bot owner. IDs from other accounts are rejected. Ensure the target message for comment/question/status/poll reference exists in the same conversation.

## Safety notes

- `conditional_reveal_message` is a spoiler UI, not encryption.
- `poll_add_option_message` is a proposal and does not mutate poll options.
- Internal E2EE, receipts, device sync, call signaling, and history sync remain non-public.
- Do not upload `.env`, bot token vault, or Android signing keys into the ZIP or Git repository.
