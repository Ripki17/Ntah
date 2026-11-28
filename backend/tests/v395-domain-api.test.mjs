import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('v3.9.5 pin endpoints use the effective early-registered parity routes and safe pin policy', async () => {
  const server = await read('../server.js');
  const parity = await read('../lib/parity-routes.js');
  const android = await read('../../client-android/app/src/main/java/id/my/rkadesign/rkachat/Net.kt');
  assert.match(server, /notifyUser: \(uid, payload\) => nativeProtocol\?\.notifyUser\?\.\(uid, payload\)/);
  assert.match(parity, /app\.get\('\/api\/conversations\/:id\/pins'/);
  assert.match(parity, /app\.post\('\/api\/messages\/:id\/pin'/);
  assert.match(parity, /app\.delete\('\/api\/messages\/:id\/pin'/);
  assert.match(parity, /m\.deletedForEveryone\|\|m\.viewOnce\|\|m\.viewOnceText\|\|m\.encryption/);
  assert.match(parity, /canManageConversationPins\(c,req\.user\.id\)/);
  assert.match(parity, /c\.pinnedMessageIds\.length>=3/);
  assert.match(parity, /notifyUser\?\.\(uid,\{t:'pin_event'/);
  assert.doesNotMatch(server, /app\.post\('\/api\/messages\/:id\/pin'/, 'avoid registering a later duplicate handler');
  assert.match(android, /"pin_event"\s*->\s*Repo\.setPinned/);
});

test('v3.9.5 specialized domain operations remain behind authenticated user routes', async () => {
  const server = await read('../server.js');
  const parity = await read('../lib/parity-routes.js');
  const schema = JSON.parse(await read('../public/developers/message-schema.json'));
  const rows = new Map(schema.types.map(row => [row.type, row]));
  assert.match(parity, /app\.patch\('\/api\/conversations\/:id\/settings'/);
  assert.match(server, /app\.patch\('\/api\/conversations\/:id\/group'/);
  assert.match(parity, /app\.post\('\/api\/workspaces\/:workspaceId\/join'/);
  assert.match(server, /app\.post\('\/api\/statuses\/:id\/like'/);
  assert.equal(rows.get('story_reaction')?.status, 'action_sendable');
  assert.equal(rows.get('story_reaction')?.botApiSupported, false);
  assert.equal(rows.get('ephemeral_setting')?.status, 'specialized_sendable');
  assert.equal(rows.get('group_description')?.status, 'specialized_sendable');
  assert.equal(rows.get('membership_request')?.status, 'specialized_sendable');
  assert.equal(rows.get('membership_request')?.botApiSupported, false);
  for (const type of ['pin_event','star_event','story_view','channel_admin_event','group_event','membership_decision']) {
    assert.equal(rows.get(type)?.status, 'server_only', type);
    assert.equal(rows.get(type)?.botApiSupported, false, type);
  }
});
