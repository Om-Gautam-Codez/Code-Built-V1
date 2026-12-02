// dev/ai/mockProvider.js
// A fake provider for deterministic testing without a real LLM.
const { BaseProvider } = require('./provider');

class MockProvider extends BaseProvider {
  constructor(config) {
    super(config || {});
    this.type = 'mock';
    this.script = []; // Sequence of responses to give
    this.currentStep = 0;
  }

  setScript(scriptArray) {
    this.script = scriptArray;
    this.currentStep = 0;
  }

  async detect() { return { available: true }; }
  async connect() { return { success: true }; }
  async listModels() { return { models: [{ id: 'mock-model' }] }; }

  async chat(payload) {
    if (this.currentStep >= this.script.length) {
      return { content: "I have finished my scripted actions.", tool_calls: null };
    }

    const step = this.script[this.currentStep];
    this.currentStep++;

    // If the script step is a tool call, format it like OpenAI/Ollama does
    if (step.tool_call) {
      return {
        content: null,
        tool_calls: [{
          id: 'call_' + this.currentStep,
          function: {
            name: step.tool_call.name,
            arguments: JSON.stringify(step.tool_call.args)
          }
        }]
      };
    }

    // Else, return final text
    return { content: step.content, tool_calls: null };
  }
}

module.exports = MockProvider;