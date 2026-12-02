// dev/ai/provider.js
// Phase 1 Local AI: base provider contract + shared utilities.
// Local-only constraint: endpoints must resolve to localhost / 127.0.0.1 / ::1.

class BaseProvider {
  constructor(config) {
    this.config = config || {};
    this.id = this.config.id || null;
    this.type = this.config.type || 'unknown';
    this.label = this.config.label || this.type;
    this.endpoint = this.config.endpoint || '';
    this.status = 'disconnected'; // disconnected | connecting | connected | error
    this.lastError = null;
  }

  async detect() { throw new Error('detect() not implemented'); }
  async connect() { throw new Error('connect() not implemented'); }
  async disconnect() { this.status = 'disconnected'; return { success: true }; }
  async listModels() { throw new Error('listModels() not implemented'); }
  async chat() { throw new Error('chat() not implemented'); }
  async streamChat() { throw new Error('streamChat() not implemented'); }

  getCapabilities() {
    return {
      listModels: false,
      chat: false,
      streamChat: false,
      loadModel: false,
      unloadModel: false,
      downloadModels: false
    };
  }

  async loadModel()   { return { success: false, error: 'loadModel not supported by ' + this.type }; }
  async unloadModel() { return { success: false, error: 'unloadModel not supported by ' + this.type }; }

  getStatus() {
    return {
      id: this.id,
      type: this.type,
      label: this.label,
      endpoint: this.endpoint,
      status: this.status,
      lastError: this.lastError
    };
  }
}

// HTTP fetch with timeout, using native fetch (Node 18+ in Electron).
async function httpFetch(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(function () { controller.abort(); }, timeoutMs || 10000);
  try {
    const res = await fetch(url, Object.assign({}, options, { signal: controller.signal }));
    return res;
  } finally {
    clearTimeout(timer);
  }
}

// Only allow local endpoints. Rejects non-local hostnames.
function validateLocalEndpoint(endpoint, allowCustomRemote) {
  if (!endpoint || typeof endpoint !== 'string') {
    return { valid: false, error: 'No endpoint provided' };
  }
  let u;
  try { u = new URL(endpoint); }
  catch (e) { return { valid: false, error: 'Invalid URL format' }; }

  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// or https:// allowed' };
  }

  if (!allowCustomRemote) {
    const host = u.hostname;
    const isLocal =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '0.0.0.0';
    if (!isLocal) {
      return { valid: false, error: 'Only local endpoints allowed (localhost / 127.0.0.1)' };
    }
  }

  return { valid: true };
}

function normalizeEndpoint(endpoint) {
  if (!endpoint) return endpoint;
  return endpoint.replace(/\/+$/, '');
}

module.exports = {
  BaseProvider,
  httpFetch,
  validateLocalEndpoint,
  normalizeEndpoint
};