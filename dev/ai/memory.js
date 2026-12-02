// dev/ai/memory.js
// Phase 2: Project Memory Manager
const fs = require('fs-extra');
const path = require('path');
const { analyzeProject } = require('../devSetup'); // Reusing existing Dev Mode logic

function getMemoryPath(projectPath) {
  return path.join(projectPath, '.devmode', 'ai-memory.json');
}

function loadMemory(projectPath) {
  const memPath = getMemoryPath(projectPath);
  try {
    if (fs.existsSync(memPath)) {
      return fs.readJsonSync(memPath);
    }
  } catch (e) {
    console.warn('[memory] Failed to load', e.message);
  }
  return null;
}

function saveMemory(projectPath, memoryData) {
  const memPath = getMemoryPath(projectPath);
  try {
    fs.ensureDirSync(path.dirname(memPath));
    fs.writeJsonSync(memPath, memoryData, { spaces: 2 });
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// Auto-scan project and create a draft memory
async function bootstrapMemory(projectPath) {
  // 1. Reuse existing Dev Mode setup detection
  const setupData = await analyzeProject(projectPath);
  
  if (!setupData || !setupData.exists) {
    return { success: false, error: 'Invalid project path' };
  }

  // 2. Create the memory structure
  const memory = {
    _meta: {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      version: 1
    },
    identity: {
      name: setupData.name || 'Unknown',
      path: setupData.path,
      types: (setupData.types || []).map(t => t.label), // e.g. ["Electron Desktop App", "Node.js"]
      entryPoint: 'Not detected yet'
    },
    understanding: {
      runtime: setupData.setup?.runtime?.detail || 'Unknown',
      packageManager: setupData.setup?.packageManager?.detail || 'Unknown',
      hasDependencies: setupData.indicators?.packageJson || false
    },
    rules: [
      "Do not touch node_modules or .git",
      "Always use local, offline resources"
    ],
    state: {
      currentFocus: "Initial setup",
      lastAction: "Memory bootstrapped automatically"
    }
  };

  // Optional: Try to detect entry point from package.json
  const pkgPath = path.join(projectPath, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = fs.readJsonSync(pkgPath);
      if (pkg.main) memory.identity.entryPoint = pkg.main;
    } catch(e) {}
  }

  const saveResult = saveMemory(projectPath, memory);
  if (!saveResult.success) return saveResult;

  return { success: true, memory };
}

// Helper to redact secrets and limit size
function sanitizeHistoryEvents(events) {
  if (!Array.isArray(events)) return [];
  
  return events.map(e => {
    let safeEvent = { ...e };
    
    // 1. Sanitize Arguments (Regex for JSON-like structures)
    if (safeEvent.args) {
      let argsStr = typeof safeEvent.args === 'string' ? safeEvent.args : JSON.stringify(safeEvent.args);
      // Match keys like "password": "...", 'apiKey': '...', token=...
      const secretRegex = /(["']?(?:password|token|api[_-]?key|secret|auth|bearer|private[_-]?key)["']?\s*[:=]\s*)(["'])(.*?)\2/gi;
      argsStr = argsStr.replace(secretRegex, '$1$2[REDACTED]$2');
      
      // Limit size
      safeEvent.args = argsStr.length > 500 ? argsStr.slice(0, 500) + '... [TRUNCATED]' : argsStr;
    }
    
    // 2. Sanitize Result
    if (safeEvent.result) {
      let resStr = typeof safeEvent.result === 'string' ? safeEvent.result : JSON.stringify(safeEvent.result);
      
      // Sometimes command outputs contain secrets
      const secretRegex = /(["']?(?:password|token|api[_-]?key|secret|auth|bearer)["']?\s*[:=]\s*)(["'])(.*?)\2/gi;
      resStr = resStr.replace(secretRegex, '$1$2[REDACTED]$2');

      safeEvent.result = resStr.length > 1000 ? resStr.slice(0, 1000) + '... [TRUNCATED]' : resStr;
    }
    
    return safeEvent;
  });
}

function appendTaskHistory(projectPath, taskData) {
  const historyPath = path.join(projectPath, '.devmode', 'ai-history.json');
  try {
    let history = [];
    if (fs.existsSync(historyPath)) {
      history = fs.readJsonSync(historyPath);
    }
    
    // GPT Priority C: Save complete structured task history
    const taskRecord = {
      taskId: 'task-' + Date.now(),
      projectId: path.basename(projectPath),
      userRequest: taskData.prompt,
      startTime: taskData.startTime || new Date().toISOString(),
      endTime: new Date().toISOString(),
      status: taskData.status || 'completed',
      model: taskData.model || 'unknown',
      events: sanitizeHistoryEvents(taskData.events || []), // Sanitized events
      finalReport: taskData.response,
      iterations: taskData.iterations || 1
    };

    history.push(taskRecord);
    
    if (history.length > 50) history = history.slice(history.length - 50);
    
    fs.ensureDirSync(path.dirname(historyPath));
    fs.writeJsonSync(historyPath, history, { spaces: 2 });
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}
module.exports = {
  loadMemory,
  saveMemory,
  bootstrapMemory,
  getMemoryPath,
  appendTaskHistory
};