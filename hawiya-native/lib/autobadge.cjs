'use strict';
// Message-associated WhatsApp badge metadata has no RKA-native equivalent.
const disabled = { hasBadge: () => false, saveBadge: () => false, getAuto: () => false, setAuto: () => false, sendBadge: async () => ({ skipped: true }), isCaseCommand: () => false };
module.exports = disabled;
