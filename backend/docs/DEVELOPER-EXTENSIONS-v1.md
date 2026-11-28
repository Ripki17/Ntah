# R,K,A CHAT Developer Extension Cards — v1

`generic_extension` lets a bot publish a small, branded card without asking Android or Web to execute code. Every renderer interprets the same whitelisted component schema.

## Node.js Bot SDK

```js
await ctx.replyWithExtension({
  namespace: 'id.rkadesign.buildbot',
  schemaVersion: '1.0.0',
  title: 'Build status',
  fallbackText: 'Perbarui R,K,A CHAT untuk melihat detail.',
  components: [
    { kind: 'badge', text: 'LULUS' },
    { kind: 'key_value', label: 'Versi', value: '3.9.5' },
    { kind: 'list', items: ['Syntax check', 'Unit tests', 'Schema parity'] },
    { kind: 'code', language: 'text', code: 'BUILD OK' }
  ]
});
```

## HAWIYA builder

```js
const card = new Extension(transport, 'id.rkadesign.buildbot', 'Build status')
  .setVersion('1.0.0')
  .addBadge('LULUS')
  .addKeyValue('Versi', '3.9.5')
  .addList(['Syntax check', 'Unit tests'])
  .addCode('text', 'BUILD OK')
  .setFallback('Perbarui R,K,A CHAT untuk melihat detail.');
await card.send(chatId);
```

## Supported components

| kind | fields |
|---|---|
| `heading` | `text` |
| `text` | `text` |
| `badge` | `text` |
| `key_value` | `label`, `value` |
| `list` | `items` (1–12 strings) |
| `code` | `language`, `code` |
| `quote` | `text` |
| `divider` | none |

A card may contain 1–24 components and a bounded payload. Namespace uses a reverse-DNS style identifier. Component text and code have per-field limits; aggregate rendered text is capped. Do not put credentials, personal access tokens, or private user data into shared cards.

## Security and compatibility

No arbitrary HTML, JavaScript, iframe, shell, plugin download, remote module, or native bridge is accepted. The extension is display-only; action callbacks must use the regular, server-authorized RKA Bot API interaction routes. Client version code `395` is required for the expanded renderer. Older clients see a text fallback, while the original structured message stays in storage for later rendering after upgrade.
