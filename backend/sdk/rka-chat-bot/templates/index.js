'use strict';

const { RkaChatBot } = require('rka-chat-bot');

const bot = new RkaChatBot({
  token: process.env.BOT_TOKEN,
  baseURL: process.env.RKA_CHAT_API
});

bot.start(async (ctx) => {
  if (ctx.text === '/start') {
    await ctx.reply('Halo! Bot R,K,A CHAT berhasil aktif.');
    return;
  }
  if (ctx.text === '/id') {
    await ctx.reply(`ID percakapan: ${ctx.chat.id}`);
    return;
  }
  if (ctx.text.startsWith('/echo ')) {
    await ctx.reply(ctx.text.slice(6).slice(0, 3500));
  }
});

bot.launch().catch((error) => {
  console.error('Bot gagal dijalankan:', error.message);
  process.exitCode = 1;
});

process.once('SIGINT', async () => { await bot.stop(); process.exit(0); });
process.once('SIGTERM', async () => { await bot.stop(); process.exit(0); });
