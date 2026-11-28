'use strict';

const STORY_AUDIENCES = Object.freeze(['everyone', 'contacts', 'selected', 'only_me']);

function normalizeStoryAudience(value, userIds = []) {
  const mode = STORY_AUDIENCES.includes(String(value || 'everyone')) ? String(value || 'everyone') : 'everyone';
  const allowedUserIds = mode === 'selected' && Array.isArray(userIds)
    ? [...new Set(userIds.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 100)))].slice(0, 200)
    : [];
  return { mode, allowedUserIds };
}

function canViewStory(viewerId, story, database, isBlocked = () => false) {
  if (!viewerId || !story) return false;
  const ownerId = story.userId || story.author;
  if (!ownerId) return false;
  if (viewerId === ownerId) return true;
  if (isBlocked(ownerId, viewerId)) return false;
  const audience = story.audience && typeof story.audience === 'object'
    ? story.audience
    : { mode: 'everyone', allowedUserIds: [] };
  switch (audience.mode) {
    case 'only_me': return false;
    case 'contacts': return (database?.contacts || []).some(row => row.ownerId === ownerId && row.contactUserId === viewerId);
    case 'selected': return Array.isArray(audience.allowedUserIds) && audience.allowedUserIds.includes(viewerId);
    default: return true;
  }
}

module.exports = { STORY_AUDIENCES, normalizeStoryAudience, canViewStory };
