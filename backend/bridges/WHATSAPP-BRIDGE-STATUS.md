# WhatsApp bridge status

Status in v2.7.1: **not implemented**.

RKA Web QR pairing already links RKA accounts to RKA browser sessions. It is not a WhatsApp QR. RKA's Bot API uses RKA bot tokens and cannot turn a personal WhatsApp account into an RKA bot.

A future WhatsApp connector must be a separately isolated provider adapter. It must bind only after the account owner completes the provider's real pairing handshake, keep credentials encrypted and inaccessible to bot developers, support disconnect/revoke, apply per-account authorization, and avoid exposing personal chat history to RKA bots by default. The connector must disclose whether it uses an official WhatsApp Business integration or a third-party WhatsApp Web client library and the associated reliability/terms limitations.
