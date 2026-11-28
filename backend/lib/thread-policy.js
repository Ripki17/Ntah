'use strict';

function normalizeThreadReply(input = {}, cleanText = (v, n) => String(v ?? '').trim().slice(0, n)) {
  const text = cleanText(input?.text, 4000);
  if (!text) throw new TypeError('Balasan thread tidak boleh kosong.');
  if (input?.encryptedEnvelope || input?.viewOnceText) throw new TypeError('Thread saat ini hanya menerima teks biasa yang dapat disinkronkan.');
  return { text };
}
module.exports = { normalizeThreadReply };
