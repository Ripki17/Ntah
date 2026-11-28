# Pairing console v1.1.2

- Corrected default R,K,A CHAT API base URL to `https://rkachat.rkadesignpanel.my.id`.
- Removed the need to put a one-time pairing code into an environment variable.
- Added an interactive console prompt when no encrypted bot token is found.
- Checks `/api/health` before asking for a code, to avoid making the user copy a code while the API is unreachable.
- Accepts exactly 10 hexadecimal characters, with optional spaces/hyphens.
- Does not echo the code to application logs.
- Exchanges the one-time code once and persists the returned token encrypted in the token vault.
- Existing token vaults still skip pairing and start without prompting.
