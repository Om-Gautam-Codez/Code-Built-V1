// dev/ai/providers/lmstudio.js
// LM Studio adapter — LM Studio exposes an OpenAI-compatible API at /v1.

const OpenAICompatibleProvider = require('./openaiCompatible');

const DEFAULT_ENDPOINT = 'http://127.0.0.1:1234/v1';

class LMStudioProvider extends OpenAICompatibleProvider {
  constructor(config) {
    super(Object.assign({}, config, {
      type: 'lmstudio',
      label: (config && config.label) || 'LM Studio',
      endpoint: (config && config.endpoint) || DEFAULT_ENDPOINT
    }));
  }
}

module.exports = LMStudioProvider;