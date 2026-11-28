'use strict';

const CHUNK_BYTES = 2 * 1024 * 1024;
function normalizeInit(input, maxBytes) {
  const name = String(input?.fileName || 'file').split(/[\\/]/).pop().replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) || 'file';
  const mime = String(input?.mime || 'application/octet-stream').toLowerCase().slice(0, 100);
  const totalBytes = Number(input?.totalBytes);
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 1 || totalBytes > maxBytes) throw new TypeError('Ukuran file tidak valid atau melampaui batas upload.');
  if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mime)) throw new TypeError('MIME file tidak valid.');
  const requestedMediaId = input?.mediaId == null || input.mediaId === '' ? null : String(input.mediaId);
  if (requestedMediaId && !/^[A-Za-z0-9_-]{3,120}$/.test(requestedMediaId)) throw new TypeError('ID media klien tidak valid.');
  return { fileName: name, mime, totalBytes, requestedMediaId, chunkBytes: CHUNK_BYTES, totalChunks: Math.ceil(totalBytes / CHUNK_BYTES) };
}
function expectedChunkSize(session, index) {
  if (!Number.isInteger(index) || index < 0 || index >= session.totalChunks) return -1;
  return index === session.totalChunks - 1 ? session.totalBytes - (session.totalChunks - 1) * session.chunkBytes : session.chunkBytes;
}
module.exports = { CHUNK_BYTES, normalizeInit, expectedChunkSize };
