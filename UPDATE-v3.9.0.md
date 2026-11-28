# R,K,A CHAT v3.9.0 — Workflow Rich Messages

Adds eight validated public structured-message families:
- bot_workflow_card
- approval_request / approval_response
- workflow_step_update
- code_diff_card
- voice_transcription_card
- collaborative_canvas_snapshot
- automation_recipe_card

Backend registry, validation rules, SDK context helpers, developer JSON schema, public protocol copy, and proto declarations are updated. These payloads are descriptive/interactivity data; no message triggers arbitrary code, shell, or automation execution. Canvas types and transcript segments are bounded. Approval response is only a UI payload; server-side action authorization remains required.

## Validation
- `npm run check`: passed
- `npm run test:unit`: 174/174 passed
- Android APK build and native renderer integration are not verified in this update.
