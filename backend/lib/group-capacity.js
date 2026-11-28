'use strict';

const MAX_GROUP_MEMBERS = 1500;

function planGroupMemberAdditions(existingMembers, candidateMembers, limit = MAX_GROUP_MEMBERS) {
  const current = [...new Set(Array.isArray(existingMembers) ? existingMembers : [])];
  const additions = [...new Set(Array.isArray(candidateMembers) ? candidateMembers : [])]
    .filter(userId => !current.includes(userId));
  const remainingSlots = Math.max(0, limit - current.length);
  return {
    additions,
    remainingSlots,
    exceedsLimit: current.length + additions.length > limit,
  };
}

module.exports = { MAX_GROUP_MEMBERS, planGroupMemberAdditions };
