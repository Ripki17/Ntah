# AI Rich Blocks — v3.8.0

| Type | Description | Bound |
|---|---|---|
| `ai_rich_map` | Map center and annotations | Up to 20 annotations |
| `ai_rich_table` | Structured rows/cells | 31 rows, 12 cells/row |
| `ai_rich_code` | Language + code blocks | 20 blocks, 20,000 chars total |
| `ai_rich_latex` | Safe math expressions | 20 expressions |
| `ai_image_grid` | Images from uploaded media | 1–16 unique media IDs |
| `ai_inline_image` | Aligned inline image | HTTPS tap URL only |
| `ai_dynamic_chart` | Bar/line/pie data | 60 labels, 6 series |
| `study_quiz` | Private participant quiz answer | 2–8 options |

## Node.js SDK

```js
await ctx.replyWithAiMap({ centerLatitude: -6.2, centerLongitude: 106.8, annotations: [] });
await ctx.replyWithAiTable({ rows: [{ items: ['Name', 'Status'], isHeading: true }, { items: ['Chat', 'Active'] }] });
await ctx.replyWithAiCode({ codeLanguage: 'javascript', codeBlocks: [{ codeContent: 'const x = 1;' }] });
await ctx.replyWithAiLatex({ expressions: [{ latexExpression: 'a^2 + b^2 = c^2' }] });
await ctx.replyWithAiImageGrid({ items: [{ mediaId: 'UPLOADED_MEDIA_ID' }] });
await ctx.replyWithAiInlineImage({ mediaId: 'UPLOADED_MEDIA_ID', alignment: 'center' });
await ctx.replyWithAiChart({ chartType: 'bar', labels: ['Jan'], series: [{ name: 'Active', values: [10] }] });
await ctx.replyWithStudyQuiz({ question: '6 × 7?', options: [{ id: '42', label: '42' }, { id: '36', label: '36' }] });
```

All payloads are validated by the backend. Media references must belong to the sending bot/account. The study quiz API only returns the current member's own selected option IDs, not other participants' answers.


## SDK middleware and event routing

```js
bot.use(async (ctx, next) => {
  ctx.state.startedAt = Date.now();
  await next();
});

bot.onMessageType('study_quiz', async (ctx) => {
  // ctx.message.payload berisi payload tervalidasi.
  await ctx.reply('Silakan pilih jawaban pada kartu kuis.');
});

bot.onCommand('help', async (ctx) => {
  await ctx.reply('Perintah: /help, /menu');
});

bot.onError((error, ctx) => {
  console.error('Bot handler error:', error.message, ctx?.chatId);
});
```

## Rendering contract

- Web menampilkan map, table, code, chart, image grid, dan inline image sebagai komponen terpisah.
- Android memiliki renderer native; LaTeX menggunakan fallback teks bila renderer matematika tidak tersedia.
- Media selalu memakai `mediaId` yang diunggah dan dimiliki pengirim.
- `study_quiz` hanya mengembalikan pilihan milik peserta yang sedang login. Jawaban peserta lain tidak masuk ke state publik.
- HTML mini-app berjalan dalam sandbox terpisah dan tidak mewarisi cookie, storage, atau akses jaringan aplikasi.
