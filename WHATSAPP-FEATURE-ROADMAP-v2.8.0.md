# WhatsApp Feature Reference Roadmap — R,K,A CHAT

Reference date: 25 November 2026. This is a prioritized adaptation list, not a claim that beta WhatsApp features are stable or available to every account.

| Feature | Current RKA state | Proposed work |
|---|---|---|
| Sticker reactions up to 20 | Implemented in backend and tests | Verify Android/Web UI parity and sticker picker behavior |
| Smart text actions: phone/email | Web link actions are present | Add safe date-to-calendar and address-to-map actions on-device, with explicit tap |
| Shared chat themes | Shared sync not implemented / not verified | Add per-conversation theme event, member permissions, and Android/Web sync |
| Sound stickers | Not implemented | Define media bundle (`sticker` + optional audio track), muted-by-default playback, tap-to-play, and sender-side validation |
| Dual-camera photo/video | Not implemented | Android camera capture pipeline with device capability checks and a single composed output file |
| Contextual chat preview | Not implemented | Privacy-aware preview without changing read receipts |
| Secure backup | Local backup scaffolding exists; production E2EE backup is not verified | Separate backup key derivation, recovery UX, and external security review |

## Source notes

- Sound stickers are rolling out to some WhatsApp Android beta users as of 25 Nov 2026. <https://wabetainfo.com/whatsapp-is-rolling-out-new-sound-sticker-messages-on-android/>
- Dual-camera capture is rolling out to some Android beta users as of 24 Nov 2026. <https://wabetainfo.com/whatsapp-is-rolling-out-a-dual-camera-mode-on-android/>
- Shared chat themes are rolling out to some Android beta users as of 20 Nov 2026. <https://wabetainfo.com/whatsapp-is-rolling-out-shared-chat-themes-on-android/>
- Message text actions detect phone numbers, dates, addresses, and email addresses; rollout is gradual. <https://wabetainfo.com/whatsapp-is-rolling-out-message-text-actions-on-android-and-ios/>
- Sticker reactions supporting up to 20 stickers are being rolled out to some beta users; RKA already has a tested cap of 20. <https://wabetainfo.com/whatsapp-is-rolling-out-message-sticker-reactions-on-android/>
