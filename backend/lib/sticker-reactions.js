'use strict';

const MAX_STICKER_REACTIONS = 20;

function addStickerReaction(reactions, reaction) {
  const rows = Array.isArray(reactions) ? reactions : [];
  const stickers = rows.filter((item) => item && item.type === 'sticker');
  if (stickers.length >= MAX_STICKER_REACTIONS) {
    return { ok: false, reason: 'limit', reactions: rows };
  }
  return { ok: true, reactions: [...rows, reaction] };
}

function removeStickerReaction(reactions, reactionId, userId) {
  const rows = Array.isArray(reactions) ? reactions : [];
  const index = rows.findIndex((item) => item && item.type === 'sticker' && item.id === reactionId && item.userId === userId);
  if (index < 0) return { ok: false, reason: 'not_found', reactions: rows };
  return { ok: true, reactions: rows.filter((_, i) => i !== index) };
}

module.exports = { MAX_STICKER_REACTIONS, addStickerReaction, removeStickerReaction };
