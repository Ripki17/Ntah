# Migration guide v3.0.0

## Before deployment

1. Back up the complete `DATA_DIR` and database snapshot.
2. Preserve the existing `.env`, `client-android/google-services.json`, Android signing keystore, `release.properties`, server URL configuration, and SMTP/Firebase credentials. They are not replaced by this source release.
3. Deploy to a staging instance first. This backend retains a single-writer state model; do not start multiple Node workers against the same JSON/JSONB state store.
4. Use Node.js 20+, run `npm install`, `npm run check`, `npm run test:unit`, then start one backend process.
5. Ensure the runtime can write to `DATA_DIR`, including the temporary upload directory.

## New optional environment settings

```dotenv
# GIF search (Tenor)
TENOR_API_KEY=

# Automatic speech transcription; HTTPS OpenAI-compatible multipart endpoint
TRANSCRIPTION_API_URL=
TRANSCRIPTION_API_KEY=
TRANSCRIPTION_MODEL=whisper-1
```

FFmpeg must be installed on the server and built with the encoders/filters required for the operation. Sticker creation specifically requires `libwebp`. Live audio requires a separate LiveKit deployment and the existing `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, plus suitable TURN/network configuration.

## Data compatibility

v3.0.0 extends the state collections for message edits, scheduled recurrence metadata, public profile handles, social event records and RSVPs, transcript records, sticker pack installation, media version records, and album metadata. Startup normalization initializes missing collections. Existing conversation and user records are not intentionally rewritten to remove prior fields. Keep a pre-upgrade backup so rollback can restore the full previous state.

## Android

- Android `versionCode` is 300 and `versionName` is `3.0.0`.
- Build using the existing project signing configuration and preserve the current application ID.
- This package contains source only; no APK has been validated or included. Do not distribute an APK until a local/CI Gradle build and device regression pass.

## Rollback

Stop the backend, restore the pre-upgrade `DATA_DIR` snapshot and prior source release, restore the previous `.env` and signing configuration, then start a single backend process. Do not attempt a partial JSON/JSONB state rollback while v3 is running.
