import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/resumable-upload-policy.js';
test('resumable upload computes stable chunk boundaries',()=>{const x=policy.normalizeInit({fileName:'clip.mp4',mime:'video/mp4',totalBytes:policy.CHUNK_BYTES+9},policy.CHUNK_BYTES*100);assert.equal(x.totalChunks,2);assert.equal(policy.expectedChunkSize(x,0),policy.CHUNK_BYTES);assert.equal(policy.expectedChunkSize(x,1),9);});
test('resumable upload rejects invalid sizes and chunk indexes',()=>{assert.throws(()=>policy.normalizeInit({fileName:'x',mime:'x',totalBytes:0},100),/Ukuran/);const x=policy.normalizeInit({fileName:'x',mime:'image/png',totalBytes:20},100);assert.equal(policy.expectedChunkSize(x,1),-1);});

test('resumable upload binds a safe stable media id for native client retries',()=>{const x=policy.normalizeInit({fileName:'voice.m4a',mime:'audio/mp4',totalBytes:99,mediaId:'message_123456'},1000);assert.equal(x.requestedMediaId,'message_123456');assert.throws(()=>policy.normalizeInit({fileName:'x',mime:'image/png',totalBytes:10,mediaId:'../bad'},100),/ID media/);});
