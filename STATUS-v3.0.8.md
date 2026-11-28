# Status v3.0.8

## Implemented in source
- Android theme tokens and shared drawable surfaces updated to Liquid Glass with iOS-blue accent and light/dark palettes.
- Chat list rows, filter chips, header, dock, bubbles and shared panels use translucent, rounded glass styling.
- Programmatic account, recovery, privacy, workspace, channel, social discovery, and media studio screens now share the canvas and glass headers/cards.
- Native group call uses a dedicated glass layout and no longer prints raw TLS exceptions. Audio calls hide the camera control.
- Web client receives a consistent Liquid Glass visual layer, responsive treatment, reduced-motion behavior, and sanitized group-call failure messages.
- LiveKit URL validator requires WSS and rejects obvious placeholder configuration.

## Automated checks
- Backend syntax: PASS; backend unit tests: 143/143 PASS after UI safety contract tests.
- HAWIYA syntax: PASS; HAWIYA tests: 10/10 PASS.
- Android resource XML: 156/156 valid.

## Not verified / external requirements
- The screenshot's actual certificate mismatch cannot be repaired from source code. The backend operator must install a correct certificate for the configured `LIVEKIT_URL` hostname and make sure DNS + WSS proxy point at the SFU.
- Android Gradle/Kotlin compile, APK signing, real-device camera/microphone permissions, and two-account group calls require CI/device access.
- LiveKit Cloud/self-hosted SFU, TURN, media ports and API credentials remain deployment dependencies.
