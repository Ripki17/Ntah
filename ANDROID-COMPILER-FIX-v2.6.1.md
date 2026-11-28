# Android Kotlin compiler fixes — v2.6.1

This patch addresses each Kotlin compiler diagnostic in the CI log supplied for v2.6.0.

## Fixes applied

1. `AccountAuth.kt`: changed `ScrollView.fillViewport` to the Android Kotlin property `isFillViewport`.
2. `GroupCallActivity.kt`: imported `kotlinx.coroutines.flow.collect` so the LiveKit room event Flow collector resolves.
3. `Status.kt`: declared the nullable `musicChip` TextView property used by status music rendering.
4. `WorkspaceActivity.kt`: replaced the nonexistent `R.color.white` reference with `android.R.color.white`.
5. `WorkspaceActivity.kt`: declared explicit `Unit` return types for `refreshWorkspaces`, `joinPublicWorkspace`, `openWorkspace`, and `openChannel`, and changed the expression-bodied launch methods to block bodies to break Kotlin's recursive return-type inference cycle.

## Build verification

The fixes map directly to all diagnostics in the supplied CI output. A local Gradle compile could not be completed in this environment because the Gradle 8.13 distribution download fails with `UnknownHostException: services.gradle.org`. Therefore this package does **not** claim that `compileReleaseKotlin` or `assembleRelease` has passed. Re-run the existing GitHub Actions workflow against this source bundle to confirm the compiler result.

## Build command

```bash
cd client-android
./gradlew :app:compileReleaseKotlin --no-daemon
./gradlew assembleRelease --no-daemon
```

The Android application IDs and signing configuration locations are unchanged. Use the original release keystore to build an installable update.
