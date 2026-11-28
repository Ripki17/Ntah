# R,K,A CHAT v3.1.3 — Console pairing flow

- Updated Android Bot Saya pairing sheet instructions: copy the one-time code from R,K,A CHAT and paste it directly into the HAWIYA Pterodactyl console prompt.
- Replaced the obsolete `RKA_PAIRING_CODE` environment-variable instructions in the shipped HAWIYA Native runtime with interactive console pairing.
- Updated the HAWIYA Bot API default base URL to `https://rkachat.rkadesignpanel.my.id`.
- Kept the existing backend Bot API contract: health preflight, one-time 10-character hexadecimal pairing code exchange, and encrypted token vault persistence.
- Android client version metadata: `versionCode 313`, `versionName 3.1.3`.
- Backend data and existing backup restore content are preserved; no database schema migration is introduced by this pairing UI change.

The standalone HAWIYA runtime is version 1.1.2. See `hawiya-native/PTERODACTYL-RKA-SETUP.md` for deployment steps.

Validation: HAWIYA runtime syntax check passed; 17/17 HAWIYA tests passed. Android Gradle release build was not run in this environment, so no APK is included or claimed.
