// dev/ai/modelManager.js
// Phase 1 Local AI: Registry and lifecycle for AI providers.

const fs = require('fs-extra');
const path = require('path');

const OllamaProvider = require('./providers/ollama');
const LMStudioProvider = require('./providers/lmstudio');
const OpenAICompatibleProvider = require('./providers/openaiCompatible');

const PROVIDER_CLASSES = {
  'ollama': OllamaProvider,
  'lmstudio': LMStudioProvider,
  'openai-compatible': OpenAICompatibleProvider
};

class ModelManager {
  constructor(configPath) {
    this.configPath = configPath;
    this.providers = {}; // id -> Provider instance
    this.activeProviderId = null;
    this.loadConfig();
  }

  loadConfig() {
    try {
      if (fs.existsSync(this.configPath)) {
        const data = fs.readJsonSync(this.configPath);
        if (data && Array.isArray(data.providers)) {
          data.providers.forEach(p => {
            if (PROVIDER_CLASSES[p.type]) {
              const instance = new PROVIDER_CLASSES[p.type](p);
              this.providers[p.id] = instance;
            }
          });
          this.activeProviderId = data.activeProviderId || null;
        }
      }
    } catch (e) {
      console.warn('[modelManager] Failed to load config:', e.message);
    }
  }

  saveConfig() {
    try {
      const data = {
        activeProviderId: this.activeProviderId,
        providers: Object.values(this.providers).map(p => p.config)
      };
      fs.ensureDirSync(path.dirname(this.configPath));
      fs.writeJsonSync(this.configPath, data, { spaces: 2 });
    } catch (e) {
      console.warn('[modelManager] Failed to save config:', e.message);
    }
  }

  addProvider(config) {
    if (!config.type || !PROVIDER_CLASSES[config.type]) {
      return { success: false, error: 'Invalid provider type' };
    }
    const id = config.id || ('prov-' + Date.now());
    if (this.providers[id]) {
      return { success: false, error: 'Provider ID already exists' };
    }
    const instance = new PROVIDER_CLASSES[config.type]({ ...config, id });
    this.providers[id] = instance;
    
    // Auto-set as active if it's the first one
    if (!this.activeProviderId) {
      this.activeProviderId = id;
    }
    this.saveConfig();
    return { success: true, provider: instance.getStatus() };
  }

  removeProvider(id) {
    if (!this.providers[id]) return { success: false, error: 'Not found' };
    delete this.providers[id];
    if (this.activeProviderId === id) {
      this.activeProviderId = null;
      // Auto-select first available if any
      const remaining = Object.keys(this.providers);
      if (remaining.length > 0) this.activeProviderId = remaining[0];
    }
    this.saveConfig();
    return { success: true };
  }

  setActiveProvider(id) {
    if (!this.providers[id]) return { success: false, error: 'Not found' };
    this.activeProviderId = id;
    this.saveConfig();
    return { success: true };
  }

  getProvider(id) {
    return this.providers[id] || null;
  }

  getActiveProvider() {
    return this.activeProviderId ? this.providers[this.activeProviderId] : null;
  }

  listProviders() {
    return Object.values(this.providers).map(p => p.getStatus());
  }
}

module.exports = ModelManager;