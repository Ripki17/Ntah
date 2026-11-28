'use strict';

class BaseBuilder {
  constructor(transport) { this.transport = transport; this.data = { title: '', body: '', footer: '', actions: [] }; }
  setTitle(value) { this.data.title = String(value || ''); return this; }
  setSubtitle(value) { this.data.subtitle = String(value || ''); return this; }
  setBody(value) { this.data.body = String(value || ''); return this; }
  setFooter(value) { this.data.footer = String(value || ''); return this; }
  setThumbnail(value) { this.data.thumbnail = value || ''; return this; }
  addButton(label, action) { this.data.actions.push({ label: String(label), action: String(action), kind: 'reply' }); return this; }
  addUrl(label, url) { this.data.actions.push({ label: String(label), url: String(url), kind: 'url' }); return this; }
  addSuggest(items) { this.data.suggestions = Array.isArray(items) ? items.map(String).slice(0, 8) : []; return this; }
  async send(chatId) { return this.transport.sendStructuredMessage({ chat_id: String(chatId), type: 'rich_card', payload: this.data }); }
}

class Button extends BaseBuilder {}
class ButtonV2 extends BaseBuilder {}
class Toolkit extends BaseBuilder {}

class Carousel extends BaseBuilder {
  constructor(transport) { super(transport); this.data.cards = []; }
  card(callback) {
    const card = {
      image(value) { this.imageUrl = String(value || ''); return this; },
      title(value) { this.titleText = String(value || ''); return this; },
      text(value) { this.bodyText = String(value || ''); return this; },
      addReply(label, action) { this.actions = this.actions || []; this.actions.push({ label: String(label), action: String(action), kind: 'reply' }); return this; },
      addUrl(label, url) { this.actions = this.actions || []; this.actions.push({ label: String(label), url: String(url), kind: 'url' }); return this; }
    };
    if (typeof callback === 'function') callback(card);
    this.data.cards.push({ image: card.imageUrl || '', title: card.titleText || '', text: card.bodyText || '', actions: card.actions || [] });
    return this;
  }
}

class AIRich extends BaseBuilder {
  constructor(transport) { super(transport); this.data.blocks = []; }
  addText(text) { this.data.blocks.push({ type: 'text', text: String(text || '') }); return this; }
  addImage(url) { this.data.blocks.push({ type: 'image', url: String(url || '') }); return this; }
  addSuggest(items) { this.data.suggestions = Array.isArray(items) ? items.map(String).slice(0, 8) : []; return this; }
}


class Extension {
  constructor(transport, namespace, title) {
    this.transport = transport;
    this.data = { namespace: String(namespace || 'rka.bot.extension'), schemaVersion: '1.0.0', title: String(title || 'Ekstensi bot'), components: [] };
  }
  setTitle(value) { this.data.title = String(value || '').slice(0, 120); return this; }
  setVersion(value) { this.data.schemaVersion = String(value || '1.0.0').slice(0, 24); return this; }
  addHeading(text) { this.data.components.push({ kind: 'heading', text: String(text || '').slice(0, 500) }); return this; }
  addText(text) { this.data.components.push({ kind: 'text', text: String(text || '').slice(0, 2000) }); return this; }
  addBadge(text) { this.data.components.push({ kind: 'badge', text: String(text || '').slice(0, 80) }); return this; }
  addKeyValue(label, value) { this.data.components.push({ kind: 'key_value', label: String(label || '').slice(0, 120), value: String(value || '').slice(0, 500) }); return this; }
  addList(items) { this.data.components.push({ kind: 'list', items: Array.isArray(items) ? items.map(x => String(x).slice(0, 300)).slice(0, 12) : [] }); return this; }
  addCode(language, code) { this.data.components.push({ kind: 'code', language: String(language || 'text').slice(0, 32), code: String(code || '').slice(0, 6000) }); return this; }
  addQuote(text) { this.data.components.push({ kind: 'quote', text: String(text || '').slice(0, 1000) }); return this; }
  addDivider() { this.data.components.push({ kind: 'divider' }); return this; }
  setFallback(text) { this.data.fallbackText = String(text || '').slice(0, 500); return this; }
  async send(chatId) { return this.transport.sendStructuredMessage({ chat_id: String(chatId), type: 'generic_extension', payload: this.data }); }
}

module.exports = { Toolkit, Button, ButtonV2, Carousel, AIRich, Extension };
