# Build validation — v2.8.3

- Backend `npm run check`: PASS.
- Backend `npm run test:unit`: PASS, 104/104.
- Web JavaScript syntax: PASS through backend check script.
- Android XML parser check: PASS for all Android resource XML files.
- Android Gradle compile: BLOCKED before Gradle project configuration. Gradle wrapper needs `https://services.gradle.org/distributions/gradle-8.13-bin.zip`, but DNS returned `java.net.UnknownHostException: services.gradle.org`.
- APK: NOT BUILT.
- Live Android/Web staging: NOT RUN.

Do not treat backend unit-test success as proof that the Android app compiles or cross-platform behavior has been certified. Run Android Studio/GitHub Actions build with Gradle network access, then execute `PARITY-MATRIX-v2.8.3.md` before production rollout.
