import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/thread-policy.js';
const clean=(v,n)=>String(v||'').trim().slice(0,n);
test('thread replies require a non-empty text body',()=>{assert.deepEqual(policy.normalizeThreadReply({text:' hello '},clean),{text:'hello'});assert.throws(()=>policy.normalizeThreadReply({text:' '},clean),/kosong/);});
test('thread replies reject unsupported encrypted and one-time envelopes',()=>{assert.throws(()=>policy.normalizeThreadReply({text:'x',viewOnceText:true},clean),/hanya menerima teks biasa/);});
