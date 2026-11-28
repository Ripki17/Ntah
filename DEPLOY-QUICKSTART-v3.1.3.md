# Deployment quickstart — R,K,A CHAT v3.1.3

## Backend

The v3.1.2 backend and restored data remain included. Keep the live `.env`, database directory, media files, and secrets when deploying. Do not overwrite a live database without taking a backup first.

## HAWIYA Pterodactyl bot

Use `hawiya-native/` (v1.1.2) as the Pterodactyl working directory. Set Startup Variables:

```env
RKA_CHAT_API=https://rkachat.rkadesignpanel.my.id
RKA_TOKEN_VAULT_SECRET=<random private secret, at least 32 characters>
RKA_TOKEN_FILE=./data/rka-bot-token.enc
RKA_POLL_INTERVAL_MS=1000
```

Start with `npm start`. When no token vault exists, HAWIYA checks the API and waits for the one-time pairing code. In R,K,A CHAT Android open **Bot Saya**, select the bot, tap **Pair ke Pterodactyl**, then paste the displayed 10-character code into the Pterodactyl console. No `RKA_PAIRING_CODE` variable is needed. The token is saved encrypted under `data/` for later restarts.

Keep the Pterodactyl `data/` volume persistent. Do not share the pairing code, vault secret, `.env`, or encrypted token file.

For exact steps, read `hawiya-native/PTERODACTYL-RKA-SETUP.md`.
