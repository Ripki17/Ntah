import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { CHUNK_BYTES, normalizeNativeUploadInit, expectedChunkSize } = require('../lib/native-resumable-upload-policy.js');

test('native upload metadata is normalized and bounded', () => {
  const row = normalizeNativeUploadInit({ mediaId: 'msg_123', fileName: '../photo one.jpg', size: CHUNK_BYTES + 13 }, 20 * 1024 * 1024);
  assert.equal(row.fileName, 'photo one.jpg');
  assert.equal(row.totalChunks, 2);
  assert.equal(row.totalBytes, CHUNK_BYTES + 13);
});

test('native upload rejects invalid media ids and impossible sizes', () => {
  assert.throws(() => normalizeNativeUploadInit({ mediaId: '../bad', size: 10 }, 100), /ID media/);
  assert.throws(() => normalizeNativeUploadInit({ mediaId: 'msg_123', size: 0 }, 100), /Ukuran/);
  assert.throws(() => normalizeNativeUploadInit({ mediaId: 'msg_123', size: 101 }, 100), /Ukuran/);
});

test('chunk sizing handles full chunks, tails, and invalid indices', () => {
  const row = { totalBytes: CHUNK_BYTES + 7, chunkBytes: CHUNK_BYTES, totalChunks: 2 };
  assert.equal(expectedChunkSize(row, 0), CHUNK_BYTES);
  assert.equal(expectedChunkSize(row, 1), 7);
  assert.equal(expectedChunkSize(row, 2), -1);
});
