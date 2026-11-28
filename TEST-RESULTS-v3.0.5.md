# Test results — v3.0.5

## Backend

- `npm run check`: PASS.
- `npm run test:unit`: PASS — 137 tests, 0 failures.
- New Rich contract checks: ordinary text receives the universal card contract; all public sendable message types preserve kind and get the shared layout; legacy presentation records normalize; encrypted presentations stay null; view-once recipient metadata is stripped.
- New client contract checks: Web shared shell and formatting, Android text binder and kind header, active origin alignment.

## HAWIYA

- `npm run check`: PASS.
- `npm test`: PASS — 10/10.

## Android resources

- XML parse: 144/144 valid.
- Gradle compile: not verified because the wrapper could not download Gradle 8.13 due DNS failure.

## Live integration

- `npm run test:integration` correctly refused to create test users/data without the explicit staging opt-in. No staging mutation was attempted.
- The supplied host could not be DNS-resolved from this environment, so API health, CORS, WebSocket, and two-account behavior remain unverified.
