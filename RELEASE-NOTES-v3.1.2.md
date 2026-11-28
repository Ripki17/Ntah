# R,K,A CHAT v3.1.2

Backend startup hotfix after the v3.1.1 data-restore package.

- Fixed startup crash caused by reading `MAX_UPLOAD_BYTES` before initialization.
- Initialized the media directory and upload limit before extended API routes are registered.
- Unified the database setting and active route upload limit.
- Added a regression test guarding the declaration order.
- Preserved the integrated account, chat, message, contact, device, call, and media backup data.

See `STARTUP-HOTFIX-v3.1.2.md` for diagnosis, validation, and deployment instructions.
