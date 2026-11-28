import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const compat = require('../lib/message-compatibility.js');

test('per-recipient compatibility leaves supported messages unchanged', () => {
  const message = { id: 'm1', type: 'bot_workflow_card', messageType: 'bot_workflow_card', payload: { title: 'Deploy' }, presentation: { kind: 'bot_workflow_card' } };
  assert.equal(compat.messageForClient(message, 391), message);
  assert.equal(compat.messageForClient({ type: 'text', text: 'Halo' }, 380).text, 'Halo');
});

test('old clients receive text fallback while stored message remains intact', () => {
  const message = { id: 'm2', type: 'approval_request', messageType: 'approval_request', text: '', payload: { title: 'Review' }, presentation: { kind: 'approval_request' } };
  const fallback = compat.messageForClient(message, 380);
  assert.equal(fallback.type, 'text');
  assert.equal(fallback.messageType, 'text');
  assert.match(fallback.text, /3\.9\.5/);
  assert.equal(fallback.compatibility.originalType, 'approval_request');
  assert.equal(message.type, 'approval_request');
  assert.equal(message.payload.title, 'Review');
});

test('compatibility detects semantic type inside generic rich wrappers', () => {
  const message = { type: 'rich', messageType: 'rich', payload: { _rkaType: 'code_diff_card', diff: '+ok' } };
  assert.equal(compat.resolveMessageKind(message), 'code_diff_card');
  assert.equal(compat.messageForClient(message, 380).compatibility.originalType, 'code_diff_card');
});

test('native frames are downgraded to safe plain text for older Android clients', () => {
  const frame = { t: 'msg', m: { id: 'm3', k: 7, body: JSON.stringify({ _rkaType: 'voice_transcription_card', transcript: 'test' }), media: '', rp: { kind: 'voice_transcription_card' } } };
  const old = compat.nativeMessageForClient(frame.m, 380);
  assert.equal(old.k, 0);
  assert.match(old.body, /Perbarui aplikasi/);
  assert.equal(old.rp, null);
  assert.equal(frame.m.k, 7);
});

test('unknown message types and invalid version input remain conservative', () => {
  const message = { type: 'future_unknown', text: 'payload' };
  assert.equal(compat.messageForClient(message, 'not-a-version'), message);
  assert.equal(compat.validVersionCode(-1), 0);
  assert.equal(compat.validVersionCode(391), 391);
});


test('realtime delivery paths apply per-client compatibility for Socket.IO and native WebSocket', async () => {
  const server = await readFile(new URL('../server.js', import.meta.url), 'utf8');
  const native = await readFile(new URL('../native-protocol.js', import.meta.url), 'utf8');
  const web = await readFile(new URL('../public/web/app.js', import.meta.url), 'utf8');
  const android = await readFile(new URL('../../client-android/app/src/main/java/id/my/rkadesign/rkachat/Net.kt', import.meta.url), 'utf8');
  assert.match(server, /socket\.data\.clientVersionCode = validVersionCode\(socket\.handshake\.auth\?\.clientVersionCode\)/);
  assert.match(server, /messageForClient\(message, socket\.data\?\.clientVersionCode/);
  assert.match(native, /nativeMessageForClient\(obj\.m, ws\.clientVersionCode\)/);
  assert.match(native, /emitSocketMessageToConversation\(c,reply,\{mine:false\}\)/);
  assert.doesNotMatch(native, /io\.to\(c\.id\)\.emit\('message:new'/);
  assert.match(web, /clientVersionCode: CLIENT_VERSION_CODE/);
  assert.match(web, /X-RKA-Client-Version/);
  assert.match(android, /X-RKA-Client-Version/);
});


test('all fourteen v3.9.0/v3.9.1 rich families downgrade for legacy clients without mutating originals', () => {
  const families = [
    'bot_workflow_card', 'approval_request', 'approval_response', 'workflow_step_update',
    'code_diff_card', 'voice_transcription_card', 'collaborative_canvas_snapshot', 'automation_recipe_card',
    'spoiler_message', 'request_phone_number_message', 'request_location_message',
    'newsletter_follower_invite_message', 'payment_reminder_message', 'split_payment_summary_message'
  ];
  for (const type of families) {
    const message = { id: `id_${type}`, type, messageType: type, text: '', payload: { marker: type }, presentation: { kind: type } };
    const oldClient = compat.messageForClient(message, 380);
    assert.equal(oldClient.type, 'text', type);
    assert.equal(oldClient.compatibility.originalType, type);
    assert.equal(oldClient.compatibility.requiredVersionCode, 391);
    assert.equal(oldClient.payload, null);
    assert.equal(message.type, type);
    assert.equal(message.payload.marker, type);
    assert.equal(compat.messageForClient(message, 391), message);
  }
});


test('v3.9.2 message families use a per-recipient fallback while preserving original content', () => {
  const families = [
    'call_log_message', 'status_add_yours_message', 'status_notification_message',
    'status_sticker_interaction_message', 'request_location_update_message',
    'media_annotation_card', 'video_end_card', 'generic_extension'
  ];
  for (const type of families) {
    const message = { id: `v392_${type}`, type, messageType: type, payload: { marker: type }, presentation: { kind: type } };
    const fallback = compat.messageForClient(message, 391);
    assert.equal(fallback.type, 'text', type);
    assert.equal(fallback.compatibility.requiredVersionCode, 392);
    assert.equal(fallback.compatibility.originalType, type);
    assert.equal(message.type, type);
    assert.equal(message.payload.marker, type);
    assert.equal(compat.messageForClient(message, 392), message);
  }
});


test('v3.9.3 new WAProto-inspired families downgrade for older clients without mutating originals', () => {
  const families = ['instant_image_message','instant_video_message','group_mention_card','bot_forwarded_card','newsletter_admin_profile_card','newsletter_admin_invite_card','scheduled_call_update_card','event_cover_card'];
  for (const type of families) {
    const message = { id: `v393_${type}`, type, messageType: type, payload: { marker: type }, presentation: { kind: type } };
    const oldClient = compat.messageForClient(message, 392);
    assert.equal(oldClient.type, 'text', type);
    assert.equal(oldClient.compatibility.requiredVersionCode, 393);
    assert.equal(oldClient.compatibility.originalType, type);
    assert.equal(message.type, type);
    assert.equal(message.payload.marker, type);
    assert.equal(compat.messageForClient(message, 393), message);
  }
});


test('v3.9.4 payment request falls back for older clients while retaining original payload', () => {
  const message = { id: 'payment_394', type: 'payment_request', messageType: 'payment_request', payload: { provider: 'pay.example', amount_minor: '25000', currency: 'IDR', description: 'Invoice' }, presentation: { kind: 'payment_request' } };
  const oldClient = compat.messageForClient(message, 393);
  assert.equal(oldClient.type, 'text');
  assert.equal(oldClient.compatibility.requiredVersionCode, 394);
  assert.equal(oldClient.compatibility.originalType, 'payment_request');
  assert.match(oldClient.text, /3\.9\.5/);
  assert.equal(compat.messageForClient(message, 394), message);
  assert.equal(message.payload.amount_minor, '25000');
});

test('v3.9.5 newsletter admin invite alias is gated by client build 395', () => {
  const message = { id: 'invite_395', type: 'newsletter_admin_invite', messageType: 'newsletter_admin_invite', payload: { channelId: 'c1', channelName: 'News', inviterName: 'Admin', expiresAt: '2027-01-01T00:00:00Z' }, presentation: { kind: 'newsletter_admin_invite' } };
  const oldClient = compat.messageForClient(message, 394);
  assert.equal(oldClient.type, 'text');
  assert.equal(oldClient.compatibility.originalType, 'newsletter_admin_invite');
  assert.equal(compat.messageForClient(message, 395), message);
});
