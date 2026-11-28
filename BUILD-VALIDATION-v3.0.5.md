# Build validation — v3.0.5

| Check | Result |
|---|---|
| Backend `npm run check` | PASS |
| Backend `npm run test:unit` | PASS — 137/137 |
| HAWIYA `npm run check` | PASS |
| HAWIYA `npm test` | PASS — 10/10 |
| Android XML parse | PASS — 144/144 |
| `client-android/server.properties` base URL | PASS — supplied HTTPS origin |
| `backend/.env.example` public/CORS origin | PASS — same supplied origin |
| Android Gradle compile | NOT VERIFIED — wrapper attempted Gradle 8.13 download and failed DNS resolution for `services.gradle.org` |
| Active backend `/api/health` | NOT VERIFIED — hostname resolution failed from this environment |
| Two-account live integration | NOT RUN — no staging endpoint/test accounts provided to the build environment |
| Signed release APK | NOT PRODUCED |

A direct `kotlinc` parse probe could not perform a full Android compile because Android SDK, generated ViewBinding classes and AndroidX dependencies are not provided to the standalone compiler invocation. It reported unresolved Android/project references; no Kotlin syntax/parser diagnostic was observed, but that is not a substitute for Gradle compilation.
