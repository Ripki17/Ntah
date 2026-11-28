# Android compiler fix — v2.6.2

## CI error addressed

The v2.6.1 workflow reported `Too many arguments for Flow<*>.collect()` and could not infer the lambda parameter in `GroupCallActivity.kt`.

## Change

- Replaced the lambda-based `collect { ... }` invocation with the explicit `FlowCollector<RoomEvent>` overload.
- Kept the same event handling for subscribed/unsubscribed video tracks and participant presence.
- Removed the lambda extension import and imported `FlowCollector`.
- Bumped Android Client `versionName` to `2.6.2` and `versionCode` to `262`.

## Verification status

The source change was inspected and the ZIP archive was integrity-checked. This environment does not have an Android SDK/Gradle installation available to run the Android Kotlin compiler, so a successful CI build is not claimed. Run `./gradlew :app:compileReleaseKotlin --no-daemon` and then `./gradlew assembleRelease --no-daemon` in GitHub Actions.
