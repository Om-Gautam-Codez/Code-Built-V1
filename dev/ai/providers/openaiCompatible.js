// dev/ai/providers/openaiCompatible.js
// OpenAI-compatible chat completions adapter.
// Used by LM Studio (/v1/*) and custom compatible endpoints.

const { BaseProvider, httpFetch, validateLocalEndpoint, normalizeEndpoint } = require('../provider');

const TIMEOUT_DETECT = 3000;
const TIMEOUT_LIST   = 5000;
const TIMEOUT_CHAT   = 180000;

class OpenAICompatibleProvider extends BaseProvider {
  constructor(config) {
    super(config);
    this.type = this.config.type || 'openai-compatible';
    this.label = this.config.label || 'OpenAI-compatible endpoint';
    this.endpoint = normalizeEndpoint(this.config.endpoint || '');
    this.apiKey = this.config.apiKey || ''; // optional
    this.allowRemote = !!this.config.allowRemote;
  }

  getCapabilities() {
    return {
      listModels: true,
      chat: true,
      streamChat: true,
      loadModel: false,
      unloadModel: false,
      downloadModels: false
    };
  }

  _headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this.apiKey) h['Authorization'] = 'Bearer ' + this.apiKey;
    return h;
  }

  async detect() {
    const v = validateLocalEndpoint(this.endpoint, this.allowRemote);
    if (!v.valid) return { available: false, error: v.error };
    try {
      const res = await httpFetch(this.endpoint + '/models', {
        method: 'GET',
        headers: this._headers()
      }, TIMEOUT_DETECT);
      if (!res.ok) return { available: false, error: 'HTTP ' + res.status };
      return { available: true };
    } catch (e) {
      return { available: false, error: e.message || 'Unreachable' };
    }
  }

  async connect() {
    this.status = 'connecting';
    this.lastError = null;
    const detected = await this.detect();
    if (!detected.available) {
      this.status = 'error';
      this.lastError = detected.error;
      return { success: false, error: detected.error };
    }
    this.status = 'connected';
    return { success: true };
  }

  async disconnect() {
    this.status = 'disconnected';
    this.lastError = null;
    return { success: true };
  }

  async listModels() {
    const res = await httpFetch(this.endpoint + '/models', {
      method: 'GET',
      headers: this._headers()
    }, TIMEOUT_LIST);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const raw = data.data || data.models || [];
    const models = raw.map(function (m) {
      return {
        id: m.id || m.name,
        name: m.id || m.name,
        size: m.size || null,
        owned: m.owned_by || null
      };
    }).filter(function (m) { return m.id; });
    return { models: models };
  }

    async chat(payload) {
    const body = {
      model: payload.model,
      messages: payload.messages || [],
      stream: false
    };
    
    // Add tools if provided
    if (payload.tools && payload.tools.length > 0) {
      body.tools = payload.tools;
    }

    const res = await httpFetch(this.endpoint + '/chat/completions', {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(body)
    }, TIMEOUT_CHAT);
    if (!res.ok) {
      let txt = '';
      try { txt = await res.text(); } catch (e) {}
      throw new Error('HTTP ' + res.status + (txt ? ' — ' + txt.slice(0, 200) : ''));
    }
    const data = await res.json();
    const choice = (data.choices && data.choices[0]) || {};
    const msg = choice.message || {};
    return {
      content: msg.content || '',
      tool_calls: msg.tool_calls || null,
      model: data.model,
      finishReason: choice.finish_reason
    };
  }

  async streamChat(payload, onChunk) {
    const body = {
      model: payload.model,
      messages: payload.messages || [],
      stream: true
    };
    const res = await httpFetch(this.endpoint + '/chat/completions', {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(body)
    }, TIMEOUT_CHAT);
    if (!res.ok) throw new Error('HTTP ' + res.status);

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullText = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payloadStr = trimmed.slice(5).trim();
        if (payloadStr === '[DONE]') return { content: fullText, done: true };
        try {
          const json = JSON.parse(payloadStr);
          const delta = json.choices && json.choices[0] && json.choices[0].delta;
          if (delta && delta.content) {
            fullText += delta.content;
            if (typeof onChunk === 'function') onChunk(delta.content);
          }
        } catch (e) { /* skip malformed line */ }
      }
    }
    return { content: fullText, done: true };
  }
}

module.exports = OpenAICompatibleProvider;