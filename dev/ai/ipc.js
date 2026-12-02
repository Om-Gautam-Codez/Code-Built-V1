// dev/ai/ipc.js
const { ipcMain } = require('electron');
const { loadMemory, saveMemory, bootstrapMemory } = require('./memory');
const { getFileTree, readFile, searchInFiles } = require('./context');
const { runAgentLoop } = require('./orchestrator');

function registerAIIPC(modelManager) {
  // Providers
  ipcMain.handle('ai-providers-list', () => {
    return { providers: modelManager.listProviders(), activeProviderId: modelManager.activeProviderId };
  });

  ipcMain.handle('ai-provider-add', (e, config) => {
    return modelManager.addProvider(config);
  });

  ipcMain.handle('ai-provider-remove', (e, id) => {
    return modelManager.removeProvider(id);
  });

  ipcMain.handle('ai-provider-set-active', (e, id) => {
    return modelManager.setActiveProvider(id);
  });

  // Connection & Models
  ipcMain.handle('ai-provider-detect', async (e, id) => {
    const p = modelManager.getProvider(id);
    if (!p) return { error: 'Provider not found' };
    try { return await p.detect(); } catch (err) { return { error: err.message }; }
  });

  ipcMain.handle('ai-provider-connect', async (e, id) => {
    const p = modelManager.getProvider(id);
    if (!p) return { error: 'Provider not found' };
    try {
      const res = await p.connect();
      modelManager.saveConfig(); // Save status changes if any
      return res;
    } catch (err) { return { error: err.message }; }
  });

  ipcMain.handle('ai-provider-disconnect', async (e, id) => {
    const p = modelManager.getProvider(id);
    if (!p) return { error: 'Provider not found' };
    try {
      const res = await p.disconnect();
      modelManager.saveConfig();
      return res;
    } catch (err) { return { error: err.message }; }
  });

  ipcMain.handle('ai-models-list', async (e, id) => {
    const p = modelManager.getProvider(id);
    if (!p) return { error: 'Provider not found' };
    try { return await p.listModels(); } catch (err) { return { error: err.message }; }
  });

  // Chat
  ipcMain.handle('ai-chat', async (e, payload) => {
    const p = modelManager.getProvider(payload.providerId);
    if (!p) return { error: 'Provider not found' };
    try { return await p.chat(payload); } catch (err) { return { error: err.message }; }
  });

  ipcMain.handle('ai-stream-chat', async (event, payload) => {
    const p = modelManager.getProvider(payload.providerId);
    if (!p) return { error: 'Provider not found' };
    
    // We need a unique ID to stream chunks back
    const streamId = 'stream-' + Date.now();
    
    // We don't await this, we let it run in background and stream
    p.streamChat(payload, (chunk) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ai-stream-chunk', { streamId, chunk });
      }
    }).then((result) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ai-stream-end', { streamId, content: result.content });
      }
    }).catch((err) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send('ai-stream-error', { streamId, error: err.message });
      }
    });

    return { success: true, streamId };
  });

 // Memory Handlers
  ipcMain.handle('ai-memory-load', async (e, projectPath) => {
    return loadMemory(projectPath);
  });

  ipcMain.handle('ai-memory-save', async (e, payload) => {
    return saveMemory(payload.projectPath, payload.memory);
  });

    ipcMain.handle('ai-memory-bootstrap', async (e, projectPath) => {
    return await bootstrapMemory(projectPath);
  });

  ipcMain.handle('ai-task-history-load', async (e, projectPath) => {
    const historyPath = require('path').join(projectPath, '.devmode', 'ai-history.json');
    if (require('fs-extra').existsSync(historyPath)) {
      return require('fs-extra').readJsonSync(historyPath);
    }
    return [];
  });

  // Context / Codebase Handlers
  ipcMain.handle('ai-context-tree', async (e, projectPath, relativePath, depth) => {
    try { return { success: true, tree: getFileTree(projectPath, relativePath, depth) }; } 
    catch (err) { return { success: false, error: err.message }; }
  });

  ipcMain.handle('ai-context-read', async (e, projectPath, relativePath) => {
    try { return { success: true, content: readFile(projectPath, relativePath) }; } 
    catch (err) { return { success: false, error: err.message }; }
  });

    ipcMain.handle('ai-context-search', async (e, projectPath, query) => {
    try { return { success: true, results: searchInFiles(projectPath, query) }; } 
    catch (err) { return { success: false, error: err.message }; }
  });

  // Agent Loop Handler
  ipcMain.handle('ai-agent-chat', async (event, payload) => {
    const p = modelManager.getProvider(payload.providerId);
    if (!p) return { error: 'Provider not found' };
    
    const sendEvent = (data) => {
      if (!event.sender.isDestroyed()) event.sender.send('ai-agent-event', data);
    };

    try {
            const result = await runAgentLoop(
        p, 
        payload.projectPath, 
        payload.model, 
        payload.history || [], 
        payload.message, 
        payload.allowWrite || false,
        payload.allowExecute || false,
        sendEvent
      );
      
            // Save to task history (with full event log)
      appendTaskHistory(payload.projectPath, {
        prompt: payload.message,
        response: result.content,
        events: result.eventLog,
        model: payload.model,
        iterations: result.iterations,
        startTime: payload.startTime
      });

      return { success: true, ...result };
    } catch (err) {
      sendEvent({ type: 'error', message: err.message });
      return { error: err.message };
    }
  });  
}

module.exports = { registerAIIPC };