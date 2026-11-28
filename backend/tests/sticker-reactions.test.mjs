import test from 'node:test';
import assert from 'node:assert/strict';
import reactions from '../lib/sticker-reactions.js';

const { MAX_STICKER_REACTIONS, addStickerReaction, removeStickerReaction } = reactions;

test('sticker reactions allow multiple stickers up to twenty', () => {
  let rows = [{ id: 'emoji1', emoji: '👍', userId: 'u1' }];
  for (let i = 0; i < MAX_STICKER_REACTIONS; i++) {
    const result = addStickerReaction(rows, { id: `s${i}`, type: 'sticker', userId: 'u1', mediaId: 'm1' });
    assert.equal(result.ok, true);
    rows = result.reactions;
  }
  assert.equal(rows.filter(x => x.type === 'sticker').length, 20);
  assert.equal(addStickerReaction(rows, { id: 'overflow', type: 'sticker' }).reason, 'limit');
});

test('sticker reaction removal is restricted to its owner', () => {
  const rows = [{ id: 's1', type: 'sticker', userId: 'owner' }, { id: 'e1', emoji: '❤️', userId: 'other' }];
  assert.equal(removeStickerReaction(rows, 's1', 'other').ok, false);
  const removed = removeStickerReaction(rows, 's1', 'owner');
  assert.equal(removed.ok, true);
  assert.deepEqual(removed.reactions, [rows[1]]);
});
