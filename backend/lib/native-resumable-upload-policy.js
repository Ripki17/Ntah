'use strict';

const CHUNK_BYTES = 2 * 1024 * 1024;
const MEDIA_ID = /^[A-Za-z0-9_.:-]{3,120}$/;

function normalizeNativeUploadInit(input, maxBytes) {
  const mediaId = String(input?.mediaId || '').trim();
  const fileName = String(input?.fileName || 'file').split(/[\\/]/).pop()
    .replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) || 'file';
  const totalBytes = Number(input?.size);
  if (!MEDIA_ID.test(mediaId)) throw new TypeError('ID media tidak valid.');
  if (!Number.isSafeInteger(totalBytes) || totalBytes < 1 || totalBytes > maxBytes) throw new TypeError('Ukuran file tidak valid atau melampaui batas upload.');
  return { mediaId, fileName, totalBytes, chunkBytes: CHUNK_BYTES, totalChunks: Math.ceil(totalBytes / CHUNK_BYTES) };
}

function expectedChunkSize(session, index) {
  if (!Number.isInteger(index) || index < 0 || index >= session.totalChunks) return -1;
  return index === session.totalChunks - 1
    ? session.totalBytes - (session.totalChunks - 1) * session.chunkBytes
    : session.chunkBytes;
}

module.exports = { CHUNK_BYTES, normalizeNativeUploadInit, expectedChunkSize };
