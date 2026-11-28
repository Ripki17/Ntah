# v3.0.5 Rich message parity matrix

| Message family | Backend contract | Web | Android | Notes |
|---|---|---|---|---|
| Ordinary text | Universal card + `text-card` | Rich text card; inline formatting, mentions, links | `Rich.bindPlainText`; inline styles, quotes, links, mentions | Semantic type remains `text` |
| Image/video/audio/file/sticker | Universal card + `media` | Media renderer with common kind badge | Existing image/video/audio/file/sticker widgets with shared kind header | Caption rendering depends on the existing message payload |
| Poll/event/form/quiz/tasks/catalog/order | Universal card + `interactive` | Dedicated interactive cards/actions | Rich/Inter type-specific binders | Existing server action and privacy rules retained |
| Location/live location | Universal card + `location` | Safe location card/link | Rich map/location renderer | Location permission remains explicit |
| Story and community | Universal card + respective semantic family | Rich card shell and type label | Existing structured Rich renderers | Generic fallback remains for unimplemented subtypes |
| Unknown public type | Universal card + `structured` fallback | Generic safe structured card | Generic structured Rich fallback | Unknown code is not executed |
| E2EE envelope | No plaintext presentation | Secure-message placeholder | Opaque body hidden by native protocol | Never decode ciphertext as Rich plaintext |
| View-once text | Recipient presentation strips content | View-once placeholder | Existing native once flow and safe card heading | Sender-only original content is not included in recipient metadata |
| Internal protocol/control events | No user Rich presentation | Not a chat bubble | Transport/control path | Excluded by internal-type policy |

## Limits

A shared Rich card shell does not mean every protocol subtype has a bespoke editor or specialized interactive controls on every client. Dedicated renderers continue to be added by type. Live parity must be confirmed with two test accounts; it was not run in this environment.
