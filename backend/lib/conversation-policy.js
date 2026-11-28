'use strict';

function canManageConversationPins(conversation, userId) {
  if (!conversation?.members?.includes(userId)) return false;
  if (conversation.type !== 'group') return true;
  return conversation.ownerId === userId || (conversation.admins || []).includes(userId);
}

module.exports = { canManageConversationPins };
