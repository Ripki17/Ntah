# R,K,A CHAT Web Calls (v2.2)

Web Client now supports direct one-to-one audio/video calls and screen sharing during video calls. The backend uses the existing authenticated call registry and Socket.IO signaling events. Media flows peer-to-peer via WebRTC and is not relayed by the application server.

## Requirements

- Serve the Web Client over HTTPS (or localhost during development).
- Allow browser camera and microphone permissions. Screen sharing also requires browser support for `getDisplayMedia`.
- Configure `STUN_URLS` for ICE discovery. For more reliable connections across restrictive NAT/firewalls, configure a TURN service using `TURN_URLS` and either `TURN_SHARED_SECRET` (recommended, time-limited credentials) or `TURN_USERNAME` + `TURN_PASSWORD`.
- Keep `JWT_SECRET` private. The authenticated `/api/calls/ice` endpoint generates per-user TURN credentials when a shared secret is configured.

## Supported behavior

- Voice call and video call from a direct chat header.
- Incoming call prompt with explicit accept/reject.
- Microphone and camera toggles.
- Screen sharing in video calls, returning to the camera track when sharing stops.
- Signaling over authenticated Socket.IO; REST signaling fallback is used if Socket.IO is unavailable.

## Limitations

- Group calls are not implemented; the server rejects Web Client call creation outside direct two-member conversations.
- No SFU/media relay is included. A TURN server is required for some network paths.
- Browser support, camera permissions, TURN reachability, and Android interop still require real-device testing.
- Call media is WebRTC-encrypted in transit by the browser stack, but this is not a complete application E2EE design for stored chat messages.
