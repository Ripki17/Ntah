# Deploy R,K,A CHAT v3.2.0

- Deploy the backend folder to the existing Node server.
- Preserve the active `.env`, `backend/data`, and media storage. Never replace them with sample values from `.env.example`.
- Set `RKA_AI_PROVIDER=gemini` (or `unlimited`, `claude`, `publicai`) and `RKA_AI_TIMEOUT_MS=25000` if enabling the built-in assistant.
- Run `npm install --omit=dev`, then `npm run check` and `npm run test:unit` in `backend`.
- Deploy HAWIYA v1.2.0 from the `hawiya-native` folder as the separate bot process. Keep its data volume, encrypted token file and vault secret.
- HAWIYA v1.2.0 commands: `.menu`, `.help`, `.start`, `.ping`, `.aihelp`, `.ai`, `.gemini`, `.geminiai`, `.unliai`, `.unlimitedai`, `.claude`, `.claudeai`, `.publicai`, `.flux`, `.fluxai`, `.ytplayv4`, `.ytmusic`, `.ocr <public HTTPS image URL>`.
- `.ytplayv4` searches and displays official links only; it is not an audio downloader.
- On Android, build and sign client 3.2.0 and admin 2.6.3 separately using the same release signing keys as previous installs.
- Admin endpoints require an admin-role token; HTTP 403 is not bypassed by changing API routes.

Developer documentation is served from `/developers/` and `/docs/` in HTML form.
