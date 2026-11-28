# Android CI failure repair validation

Date: 2026-11-25

## Reported Kotlin compiler errors addressed

| Target | Error | Repair |
|---|---|---|
| Client | `GroupCallActivity.kt:169 unresolved collect` | Import LiveKit's `io.livekit.android.events.collect` extension and collect `Room.events` with a lambda. |
| Client | `Rich.kt:688 unresolved acc` | Thread the existing accent color parameter into `bindMediaBundle`. |
| Admin | `MainActivity.kt:22 unresolved core` | Remove `androidx.core.graphics.ColorUtils`; use platform `android.graphics.Color` helpers. |
| Admin | `fillViewport` | Use the Kotlin synthetic property `isFillViewport`. |
| Admin | `ScrollView.LayoutParams` | Use `FrameLayout.LayoutParams`. |
| Admin | `ColorUtils` | Use `Color.argb` and RGB channel helpers. |
| Admin | `marginTop` | Use `topMargin`. |

## Checks completed here

- 10 source-level assertions covering every reported unresolved symbol: **10 passed**.
- Backend `npm run check`: **passed**.
- Backend `npm run test:unit`: **80 passed, 0 failed**.

## Checks not completed here

Android `assembleRelease` for client and admin was attempted, but the wrapper could not download Gradle 8.13 because this environment could not resolve `services.gradle.org` (`UnknownHostException`). Therefore **neither APK is certified as built by this environment**. Run the two Gradle builds in CI after applying this source patch.

The backend tests do not compile Kotlin and must not be interpreted as APK build validation.
