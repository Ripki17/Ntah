# R,K,A CHAT 3.9.1

Rich message coverage grows with six new public message families and dedicated Android/Web renderers for all eight workflow-rich types introduced in 3.9.0. The Node Bot SDK receives matching helper methods. A new per-device compatibility layer sends an update-required plain-text fallback to older clients while preserving the original rich payload for newer clients and post-upgrade history reload.

Android client source is 3.9.1 (`versionCode` 391). This is a source release; APK availability depends on a successful Gradle build in the current environment.


## Registry and verification

- Public Bot API registry: 151 sendable message types out of 205 schema declarations.
- HAWIYA transport whitelist is generated from and tested against the backend registry (151/151 parity).
- Backend unit suite: 182/182 passed; HAWIYA suite: 24/24 passed.
- Backend and HAWIYA syntax checks passed; 163 Android/Admin XML resources parsed successfully.
- APK compilation remains unverified because Gradle 8.13 could not be fetched in this environment.
