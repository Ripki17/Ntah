import test from 'node:test';
import assert from 'node:assert/strict';
import policy from '../lib/personal-inbox-policy.js';

test('personal inbox normalizes notes and collections', () => {
  assert.deepEqual(policy.normalizeCreate({kind:'note', text:'  Catatan  ', collection:'Ide'}), {kind:'note', title:'', text:'Catatan', collection:'Ide', messageId:null, mediaId:null, url:null});
});
test('personal inbox only accepts safe HTTPS links and valid source references', () => {
  assert.equal(policy.normalizeCreate({kind:'link', url:'https://example.com/a'}).url, 'https://example.com/a');
  assert.throws(() => policy.normalizeCreate({kind:'link', url:'javascript:alert(1)'}), /HTTPS/);
  assert.throws(() => policy.normalizeCreate({kind:'message'}), /Pesan sumber/);
  assert.throws(() => policy.normalizeCreate({kind:'file'}), /File sumber/);
});
test('personal inbox patch only allows safe fields', () => {
  assert.deepEqual(policy.normalizePatch({done:true, collection:'Arsip'}), {done:true, collection:'Arsip'});
  assert.throws(() => policy.normalizePatch({done:'yes'}), /boolean/);
});
