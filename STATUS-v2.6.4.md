# R,K,A CHAT v2.6.4 — source QA

| Check | Result |
|---|---|
| REST group creation/add-member limit | Implemented: 1,500 members |
| REST invite-link join limit | Implemented: full groups reject joins |
| Native WebSocket group create/add limit | Implemented: 1,500 members |
| Backend syntax check (`npm run check`) | PASS |
| Backend unit tests | PASS — 28/28, including new group-capacity boundary tests |
| Android Kotlin compilation / APK | Not verified in this environment |
| 1,500-member load test | Not run |

## Operational caveat
The feature enforces the membership ceiling, but it is not a claim that the current JSON snapshot store, socket fan-out, or Android member list can handle 1,500 active members under production load. Run staged load tests and verify pagination, notification fan-out, memory use, and database behavior before enabling large public groups.
