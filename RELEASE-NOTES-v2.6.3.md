# R,K,A CHAT v2.6.3 — feature update in progress

## Implemented in this source revision
- Web Client: one-time text messages. The server withholds the text body from recipient message-list responses until the recipient explicitly opens it. Each recipient can open it once.
- The open operation is authenticated, checks conversation membership, records the recipient, and refuses repeat opens.
- One-time text messages cannot be forwarded.
- Android app version metadata bumped to 2.6.3 (`versionCode 263`).

## Limitations
- This is not screenshot-proof. Browser and operating-system capture cannot be reliably blocked by this Web implementation.
- The one-time text interaction is currently wired into the Web Client; Android UI parity remains pending.
- Cloud backup, production E2EE, dual-camera capture, sticker-image reactions, and cross-platform theme synchronization are not claimed complete in this revision.
