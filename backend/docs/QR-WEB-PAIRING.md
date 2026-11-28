# QR pairing browser Web Client (v2.2)

The Web Client can now be linked from the existing Android **Perangkat Tertaut → Tautkan perangkat baru** scanner. On `/web/`, choose **QR Perangkat**, create a QR, and scan it from the already-authenticated Android account. The browser receives a short-lived pairing result over `/native`, then exchanges the approved device credential at `/api/auth/native-exchange` for a 7-day JWT.

Security properties: pairing code is random (16 hexadecimal characters), expires after 120 seconds, is single-use, requires explicit confirmation from the authenticated Android app, respects the existing active-device limit, and the native credential is exchanged only over HTTPS/WSS. The QR payload is `rka-chat://link/<code>`. Never share an active pairing QR or manual code.

Reverse proxy requirements: pass WebSocket upgrades for `/native`; use HTTPS/WSS. Pairing only works when the Android app and browser reach the same R,K,A CHAT backend.


## Multi-device capacity (v2.7.2)

The native account registry now permits up to four active native companion devices per account. A new browser/device link still requires approval from an already authenticated primary device. Pairing codes expire after 120 seconds, and device revocation disables that device credential and associated push tokens. Conversation data is shared through the same backend account store; online clients receive realtime events over their respective WebSocket/Socket.IO channels. This is application-level synchronization, not a claim of WhatsApp-compatible cryptographic multi-device sync.
