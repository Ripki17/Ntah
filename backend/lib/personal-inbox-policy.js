'use strict';

const KINDS = new Set(['note', 'link', 'message', 'file']);
const MAX_TITLE = 120;
const MAX_TEXT = 5000;

function clean(value, max) { return String(value ?? '').trim().replace(/\u0000/g, '').slice(0, max); }
function normalizeCreate(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Item Inbox tidak valid.');
  const kind = KINDS.has(input.kind) ? input.kind : 'note';
  const title = clean(input.title, MAX_TITLE);
  const text = clean(input.text, MAX_TEXT);
  const collection = clean(input.collection || 'Tersimpan', 40) || 'Tersimpan';
  const messageId = clean(input.messageId, 100);
  const mediaId = clean(input.mediaId, 100);
  let url = '';
  if (kind === 'link') {
    try {
      const parsed = new URL(String(input.url || ''));
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('URL tidak aman.');
      url = parsed.toString().slice(0, 1500);
    } catch { throw new TypeError('Tautan Inbox harus berupa URL HTTPS yang valid.'); }
  }
  if (kind === 'note' && !text) throw new TypeError('Catatan tidak boleh kosong.');
  if (kind === 'message' && !messageId) throw new TypeError('Pesan sumber wajib dipilih.');
  if (kind === 'file' && !mediaId) throw new TypeError('File sumber wajib dipilih.');
  if (kind === 'link' && !url) throw new TypeError('Tautan wajib diisi.');
  return { kind, title, text, collection, messageId: messageId || null, mediaId: mediaId || null, url: url || null };
}
function normalizePatch(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('Perubahan Inbox tidak valid.');
  const patch = {};
  if (input.title !== undefined) patch.title = clean(input.title, MAX_TITLE);
  if (input.text !== undefined) patch.text = clean(input.text, MAX_TEXT);
  if (input.collection !== undefined) patch.collection = clean(input.collection, 40) || 'Tersimpan';
  if (input.done !== undefined) {
    if (typeof input.done !== 'boolean') throw new TypeError('done harus boolean.');
    patch.done = input.done;
  }
  if (!Object.keys(patch).length) throw new TypeError('Tidak ada perubahan yang valid.');
  return patch;
}
module.exports = { KINDS, normalizeCreate, normalizePatch };
