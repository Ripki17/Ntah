# R,K,A CHAT Android build fix — v2.7.9.1

This patch addresses the Kotlin compiler failures reported by the Android CI runs on 2026-11-25.

## Client APK

1. `GroupCallActivity.kt`: LiveKit 2.29.2 exposes `Room.events` through `EventListenable`; collect it with `io.livekit.android.events.collect` and a lambda. It is not a `kotlinx.coroutines.flow.Flow` and must not be passed a `FlowCollector`.
2. `Rich.kt`: `bindMediaBundle` now receives the `acc` accent color used to color sticker-pack rows, and the call site passes it through.
3. Client version metadata: `versionCode=280`, `versionName=2.7.9.1`.

## Admin APK

1. `MainActivity.kt`: use `isFillViewport` for the `ScrollView` JavaBean property.
2. Use `FrameLayout.LayoutParams` for the child hosted by `ScrollView`.
3. Replace the `androidx.core.graphics.ColorUtils` dependency with the platform `Color.argb` / RGB helpers; the admin module does not declare AndroidX Core.
4. Use `topMargin` instead of the nonexistent `marginTop` layout parameter.
5. Admin version metadata: `versionCode=262`, `versionName=2.6.2`.

## Validation status

- Source-level checks for the reported unresolved references: passed.
- Backend JavaScript checks and unit tests: rerun separately; they do not compile Android Kotlin.
- Android APK compilation: **not verified in this container**. The Gradle 8.13 wrapper could not fetch `services.gradle.org` because DNS/network access is unavailable here. Run the two `assembleRelease` tasks in CI to obtain the definitive APK build result.

The original non-strippable JNI libraries warning is informational and was not changed by this patch.
