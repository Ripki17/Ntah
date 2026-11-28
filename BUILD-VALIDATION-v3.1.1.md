# Build Validation v3.1.1

| Check | Result |
|---|---|
| Android resource XML parse | 156/156 PASS |
| Removed unresolved inset attrs | PASS |
| Backend syntax check | PASS |
| Backend unit tests | 143/143 PASS |
| Android Gradle resource linking | Not rerun locally: Gradle 8.13 download blocked by DNS |
| Android release APK | Not built / not claimed |

The user-provided CI log specifically fails because AAPT cannot resolve `app:insetTop` and `app:insetBottom` in `activity_group_call.xml`. The v3.1.1 change removes only those invalid references. Re-run CI to verify the remaining build pipeline and APK artifact.
