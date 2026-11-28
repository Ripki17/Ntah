# R,K,A CHAT v2.7.6 — Interactive Rich Messages

## Implemented
- Poll: authenticated single/multiple voting, vote replacement, close/expiry checks, aggregate counts and live Socket.IO updates.
- Event: going/maybe/declined RSVP, per-user RSVP replacement, aggregate counts and live updates.
- Form: up to 20 declared fields, required-field checks, email/number/date/select validation, one response per user, response-count updates.
- Contact: rich contact card with telephone/email actions and copyable phone number in Web.
- Web rich cards: interactive controls, result bars, event RSVP summary, form inputs, and responsive styling influenced by the uploaded rich-UI reference.
- Android rich renderer: native poll/event/form/contact rendering and actions routed through the authenticated native rich-action channel.
- Server/native protocol: native rich state reads are permission-checked and derive poll/event/form state from the same persisted interaction records.

## Validation
- Backend syntax check: passed.
- Backend unit tests: passed, 42/42.
- Android Gradle build: not verified in this environment because Gradle 8.13 could not be downloaded (`services.gradle.org` DNS/network unavailable).
- End-to-end live REST/Socket.IO/native-device tests: not run here; must be verified against a running deployment and two test accounts.

## Scope note
This release activates the first dedicated interaction families. It does not mean all 135 schema entries are fully implemented as real-time user workflows. Some protocol metadata and advanced message families are not end-user chat actions and still need separate implementation and security review.
