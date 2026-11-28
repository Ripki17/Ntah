# R,K,A CHAT v3.0.6 — Android Build Hotfix

This is a focused source hotfix based on v3.0.5. It addresses the Kotlin errors visible in the supplied GitHub Actions build log without changing the messaging protocol or backend schema.

## Fixes

1. Added explicit `org.json.JSONArray` and `org.json.JSONObject` imports in `Main.kt`. The missing types caused cascading errors for `optString`, `optJSONArray`, collection inference, folder editing, and the associated dialog call.
2. Replaced `singleLine = true` with `setSingleLine(true)` in `SocialDiscoveryActivity.kt`, using the Android `TextView` API directly.
3. Bumped Android `versionCode` to 306 and `versionName` to 3.0.6. Backend package metadata is also aligned to 3.0.6.

No API, message protocol, data-schema, or production server changes are made in this hotfix. Existing base URL remains `https://rkachat.rkadesignpanel.my.id`.
