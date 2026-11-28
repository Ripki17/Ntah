# R,K,A CHAT v2.6.2

## Android build correction

- Fixed the Flow event collector invocation in `GroupCallActivity` by using an explicit `FlowCollector<RoomEvent>`.
- Preserved existing LiveKit room event behavior.
- Android Client version: `2.6.2` (`versionCode 262`).

This is a compiler-fix source package. A successful Android APK build and runtime validation still require CI/device verification.
