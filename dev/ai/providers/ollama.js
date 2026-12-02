// dev/ai/providers/ollama.js
// Ollama adapter — uses Ollama's native HTTP API (not OpenAI-compatible).

const { BaseProvider, httpFetch, validateLocalEndpoint, normalizeEndpoint } = require('../provider');

const DEFAULT_ENDPOINT = 'http://127.0.0.1:11434';
const TIMEOUT_DETECT = 3000;
const TIMEOUT_LIST   = 5000;
const TIMEOUT_CHAT   = 180000;

class OllamaProvider extends BaseProvider {
  constructor(config) {
    super(config);
    this.type = 'ollama';
    this.label = (config && config.label) || 'Ollama';
    this.endpoint = normalizeEndpoint((config && config.endpoint) || DEFAULT_ENDPOINT);
  }

  getCapabilities() {
    return {
      listModels: true,
      chat: true,
      streamChat: true,
      loadModel: false,   // Ollama auto-loads on first chat request
      unloadModel: true,  // via chat with keep_alive: 0
      downloadModels: false
    };
  }

  async detect() {
    const v = validateLocalEndpoint(this.endpoint, false);
    if (!v.valid) return { available: false, error: v.error };
    try {
      const res = await httpFetch(this.endpoint + '/api/tags', { method: 'GET' }, TIMEOUT_DETECT);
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
    const res = await httpFetch(this.endpoint + '/api/tags', { method: 'GET' }, TIMEOUT_LIST);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    const models = (data.models || []).map(function (m) {
      const details = m.details || {};
      return {
        id: m.name,
        name: m.name,
        size: m.size,
        modifiedAt: m.modified_at,
        family: details.family,
        parameterSize: details.parameter_size,
        quantization: details.quantization_level
      };
    });
    return { models: models };
  }

    async chat(payload) {
    const body = {
      model: payload.model,
      messages: payload.messages || [],
      stream: false
    };
    
    // Ollama uses the same OpenAI tool format for tools
    if (payload.tools && payload.tools.length > 0) {
      body.tools = payload.tools;
    }

    const res = await httpFetch(this.endpoint + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, TIMEOUT_CHAT);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    
    return {
      content: (data.message && data.message.content) || '',
      tool_calls: (data.message && data.message.tool_calls) || null, // Ollama tool calls
      model: data.model,
      done: data.done
    };
  }
  async streamChat(payload, onChunk) {
    const body = {
      model: payload.model,
      messages: payload.messages || [],
      stream: true
    };
    const res = await httpFetch(this.endpoint + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
        if (!trimmed) continue;
        try {
          const json = JSON.parse(trimmed);
          const content = json.message && json.message.content;
          if (content) {
            fullText += content;
            if (typeof onChunk === 'function') onChunk(content);
          }
          if (json.done) return { content: fullText, done: true };
        } catch (e) { /* skip malformed line */ }
      }
    }
    return { content: fullText, done: true };
  }

  async unloadModel(modelName) {
    try {
      await httpFetch(this.endpoint + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelName, messages: [], keep_alive: 0 })
      }, 10000);
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  }
}

module.exports = OllamaProvider;