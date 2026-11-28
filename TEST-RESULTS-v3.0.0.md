# Test results v3.0.0

| Suite | Result |
|---|---:|
| Backend unit tests | 129 passed / 0 failed |
| HAWIYA native runtime | 10 passed / 0 failed |
| Backend syntax checks | Pass |
| Web `app.js` syntax | Pass (included in backend `npm run check`) |
| Android XML resources | 145 parsed / 0 errors |
| ZIP integrity | Pass |
| SHA-256 | Pass |
| Android Kotlin compile | Blocked before compilation by Gradle distribution DNS failure |
| Two-account staging | Not run; staging host/credentials unavailable |

Backend unit test coverage includes session and device revocation, prekey claim, recurring schedule policy, history/transcript/forward privacy, sticker-pack media access, event visibility, profile privacy, upload chunk identity/retry policy, rich interaction permissions, workspace voice permissions, and existing regressions.
