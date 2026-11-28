# R,K,A CHAT v3.2.0 — Developer Platform & HAWIYA parity

## HAWIYA Native Bot v1.2.0
- HAWIYA transport whitelist is parity-tested against all 77 publicly sendable R,K,A CHAT message types.
- The inbound adapter preserves each native `message_type`, the original payload, media ID, and reply context even when there is no legacy Baileys-shaped message equivalent.
- `.menu` sends the illustrated JPEG banner and a grouped command list; `.aihelp` lists AI and utility commands.
- Gemini, Unlimited AI, Claude AI, PublicAI, FluxAI, YouTube Music search and OCR commands are routed before legacy commands.
- YouTube integration is search/official-link only. OCR requires a user-supplied public HTTPS image URL and DNS/IP validation.

## Backend & AI Assistant
- Built-in R,K,A CHAT assistant now uses `RKA_AI_PROVIDER` with Gemini as default; supported conversational providers are `gemini`, `unlimited`, `claude`, and `publicai`.
- `sessionsId` is maintained per user for Gemini.
- Timeout and response-size limits are applied; sensitive prompt text is not logged. Indonesian and English safety checks cover prompts and generated answers.
- Venice uncensored and audio download endpoints are intentionally not integrated. External provider contracts were supplied by the project owner and still require live deployment verification.

## Admin Console
- Adds API routes used by Android Admin for server config, notices, channel verification/deletion, bot verification/deletion, user verification/device listing/PIN reset, group verification, and invite reset.
- Admin routes remain protected by the existing `requireAdmin` role gate. The 27 API paths used by the Android Admin app were audited against backend routes.
- Android Admin now surfaces missing optional endpoint warnings and invalid/expired/non-admin session guidance.

## Website & Developer portal
- Adds a Developers redirect in the public navigation and footer.
- Replaces old portal with a new `/developers/` portal, quick start, API reference, message schema explorer, and AI provider guide.
- Generates `.html` versions of public Markdown documentation and adds an HTML archive for project-level Markdown notes.

## Version metadata
- Backend: 3.2.0
- Android client source: versionCode 320 / versionName 3.2.0
- Admin Android source: versionCode 263 / versionName 2.6.3
- HAWIYA Native: 1.2.0

This deliverable is source-only. Do not treat it as a built or signed APK unless the Gradle release task completes separately.
