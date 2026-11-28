# Android Resource Hotfix v3.1.1

## CI failure addressed

The CI log failed at `:app:processReleaseResources` while AAPT linked `activity_group_call.xml`. It reported unresolved `app:insetTop` and `app:insetBottom` attributes on four MaterialButton declarations.

## Fix

Removed the eight unresolved `app:insetTop` / `app:insetBottom` XML attributes from the four MaterialButton declarations in:

`client-android/app/src/main/res/layout/activity_group_call.xml`

All button IDs, styles, explicit heights/widths, icons, colors, corner radii, and stroke settings remain. The MaterialButton component now uses its dependency-defined default content insets; no fake app attributes were declared.

Android release identity is incremented to `versionCode 311` and `versionName 3.1.1`.

## Validation

- Parsed all 156 Android resource XML files successfully.
- Confirmed no `app:insetTop` or `app:insetBottom` remains in Android resources.
- Backend `npm run check`: PASS.
- Backend `npm run test:unit`: 143 passed, 0 failed.
- Full Android Gradle build is **not yet verified** in this environment: the wrapper cannot download Gradle 8.13 because DNS lookup for `services.gradle.org` fails here. Re-run `./gradlew assembleRelease --no-daemon --stacktrace` in CI to confirm the complete APK build.
