'use strict';

module.exports = function makeRkaReply(transport, message) {
  return async function Reply(content, options = {}) {
    const text = typeof content === 'string' ? content : String(content?.text || content?.caption || '');
    if (!text.trim()) return null;
    return transport.sendMessage(String(options.chat || message.chat), { text });
  };
};
