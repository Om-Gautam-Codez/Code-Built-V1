const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs-extra');
const { parseIndentedTree, parseJSONTree } = require('./parser');
const { createStructure, loadStructureFromDisk, applyChanges } = require('./fsEngine');
const { generateZipBuffer } = require('./zipEngine');
const { createSnapshot, restoreSnapshot } = require('./snapshot');
const { analyzeAIResponse } = require('./aiParser');
const { applyAIOperations } = require('./aiOperations');
const { analyzeProject } = require('./dev/devSetup');
const ModelManager = require('./dev/ai/modelManager');
const { registerAIIPC } = require('./dev/ai/ipc');
const { checkDependencies, buildInstallCommand } = require('./dev/devDeps');
const { detectRunCommands, getSavedRunCommand, saveRunCommand, buildRunCommand } = require('./dev/devRun');
const { loadServices, saveServices, sanitizeService, detectSuggestedServices } = require('./dev/devServices');
const { detectVerifyChecks, loadVerifyResults, saveVerifyResult, clearVerifyResults } = require('./dev/devVerify');
const { loadIssues, createOrUpdateTechnicalIssue, createBehavioralIssue, createTechnicalManualIssue, updateIssueStatus, deleteIssue, clearIssues, buildAiReport } = require('./dev/devDebug');
const { createDevSnapshot, listDevSnapshots, deleteDevSnapshot, restoreDevSnapshot } = require('./dev/devSnapshots');
const { loadIdentity, saveIdentity, validateAppId, validateVersion, suggestIdentity, prepareLogo } = require('./dev/devIdentity');
const { detectBuildCommands, scanArtifacts } = require('./dev/devBuild');
const { detectUpdaterReadiness, publishToReleases, saveConfig: saveUpdateConfig } = require('./dev/devUpdate');
const { spawn } = require('child_process');
let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280, height: 860,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.loadFile('index.html');
}

app.whenReady().then(() => {
  // Initialize AI Model Manager with config in userData
  const aiConfigPath = path.join(app.getPath('userData'), 'ai-config.json');
  const modelManager = new ModelManager(aiConfigPath);
  registerAIIPC(modelManager);

  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});
app.on('window-all-closed', () => {
  try {
    if (typeof killChildTree === 'function') {
      Object.keys(activeRuns || {}).forEach(function (id) {
        killChildTree(activeRuns[id].child);
      });
      Object.keys(activeInstalls || {}).forEach(function (id) {
        killChildTree(activeInstalls[id].child);
      });
      Object.keys(activeBuilds || {}).forEach(function (id) {
        killChildTree(activeBuilds[id].child);
      });
    }
  } catch (e) {}
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('parse-structure', (event, text) => {
  try {
    if (text.trim().startsWith('{')) return parseJSONTree(text);
    return parseIndentedTree(text);
  } catch (err) { throw new Error('Parse error: ' + err.message); }
});

ipcMain.handle('generate-zip', async (event, tree) => {
  const zipBuffer = generateZipBuffer(tree);
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: 'Save Project as ZIP',
    defaultPath: 'project.zip',
    filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
  });
  if (canceled || !filePath) return { success: false };
  await fs.writeFile(filePath, zipBuffer);
  return { success: true, path: filePath };
});

// generate-folder accepts BOTH formats:
//   - array (old): tree
//   - object (new): { tree, folderName }
ipcMain.handle('generate-folder', async (event, payload) => {
  let tree, folderName;
  if (Array.isArray(payload)) {
    tree = payload;
    folderName = '';
  } else if (payload && typeof payload === 'object') {
    tree = payload.tree;
    folderName = payload.folderName || '';
  } else {
    return { success: false, error: 'Invalid payload' };
  }
  if (!Array.isArray(tree) || tree.length === 0) {
    return { success: false, error: 'Invalid or empty tree' };
  }

  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Select Destination Folder',
    properties: ['openDirectory', 'createDirectory']
  });
  if (canceled || filePaths.length === 0) return { success: false };

  const destination = filePaths[0];

  let name = String(folderName || '').trim();
  if (!name) {
    if (tree.length === 1 && tree[0].type === 'folder') name = tree[0].name;
    else name = 'project';
  }
  name = name.replace(/[<>:"/\\|?*]/g, '_').trim() || 'project';

  const basePath = path.join(destination, name);
  fs.ensureDirSync(basePath);
  createStructure(basePath, tree);
  return { success: true, path: basePath };
});

ipcMain.handle('open-folder', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Select Project Folder',
    properties: ['openDirectory']
  });
  if (canceled || filePaths.length === 0) return null;
  const basePath = filePaths[0];
  const tree = loadStructureFromDisk(basePath);
  return { path: basePath, tree };
});

ipcMain.handle('apply-changes', async (event, { basePath, oldTree, newTree }) => {
  try {
    const snapshotPath = await createSnapshot(basePath, 'zip');
    try {
      applyChanges(basePath, oldTree, newTree);
      return { success: true, snapshotPath };
    } catch (err) {
      await restoreSnapshot(snapshotPath, basePath);
      return { success: false, error: err.message };
    }
  } catch (err) {
    return { success: false, error: 'Snapshot failed: ' + err.message };
  }
});

ipcMain.handle('rollback', async (event, { snapshotPath, basePath }) => {
  try {
    await restoreSnapshot(snapshotPath, basePath);
    return { success: true };
  } catch (err) { return { success: false, error: err.message }; }
});

ipcMain.handle('select-folder', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: 'Select Project Folder',
    properties: ['openDirectory']
  });
  if (canceled || filePaths.length === 0) return null;
  return filePaths[0];
});

ipcMain.handle('analyze-ai-response', (event, { text, basePath }) => {
  return analyzeAIResponse(text, basePath);
});

ipcMain.handle('apply-ai-operations', async (event, { basePath, operations, backupType }) => {
  try {
    const snapshotPath = await createSnapshot(basePath, backupType || 'zip');
    try {
      const results = await applyAIOperations(basePath, operations);
      return { success: true, results, snapshotPath };
    } catch (err) {
      await restoreSnapshot(snapshotPath, basePath);
      return { success: false, error: err.message, rolledBack: true };
    }
  } catch (err) {
    return { success: false, error: 'Snapshot failed: ' + err.message };
  }
});

// ---- Developer Mode: Phase 1 ----
ipcMain.handle('dev-analyze-project', async (event, projectPath) => {
  try {
    return analyzeProject(projectPath);
  } catch (err) {
    return { exists: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 2 — Dependencies ----
const activeInstalls = {}; // installId -> { child, projectPath }

ipcMain.handle('dev-check-deps', async (event, projectPath) => {
  try {
    return checkDependencies(projectPath);
  } catch (err) {
    return { applicable: false, error: err.message };
  }
});

ipcMain.handle('dev-install-deps', async (event, payload) => {
  const projectPath = payload && payload.projectPath;
  const packageManager = (payload && payload.packageManager) || 'npm';
  if (!projectPath) return { error: 'No project path' };
  if (!fs.existsSync(projectPath)) return { error: 'Project path does not exist' };

  const { cmd, args } = buildInstallCommand(packageManager);

  let child;
  try {
    child = spawn(cmd, args, {
      cwd: projectPath,
      shell: true,
      windowsHide: true
    });
  } catch (err) {
    return { error: 'Failed to spawn: ' + err.message };
  }

  const installId = 'install-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
  activeInstalls[installId] = { child, projectPath };

  function send(sender, p) {
    try { sender.send('dev-install-output', p); } catch (e) { /* window may be closed */ }
  }

  child.stdout.on('data', function (data) {
    send(event.sender, { installId, type: 'stdout', data: data.toString() });
  });
  child.stderr.on('data', function (data) {
    send(event.sender, { installId, type: 'stderr', data: data.toString() });
  });
  child.on('error', function (err) {
    send(event.sender, { installId, type: 'stderr', data: '\n[spawn error] ' + err.message + '\n' });
  });
  child.on('close', function (code) {
    delete activeInstalls[installId];
    send(event.sender, { installId, type: 'exit', code });
  });

  return { installId };
});

ipcMain.handle('dev-stop-install', async (event, installId) => {
  const entry = activeInstalls[installId];
  if (!entry) return { success: false, error: 'No such process (may have already finished).' };
  const child = entry.child;
  try {
    killChildTree(child);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 3 — Run / Stop / Restart ----
const activeRuns = {}; // runId -> { child, projectPath, command }

function killChildTree(child) {
  if (!child || !child.pid) return;
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
    } else {
      try { process.kill(-child.pid, 'SIGKILL'); } catch (e) { child.kill('SIGKILL'); }
    }
  } catch (e) { /* best effort */ }
}

ipcMain.handle('dev-detect-run-commands', async (event, projectPath) => {
  try {
    const detected = detectRunCommands(projectPath);
    const saved = getSavedRunCommand(projectPath);
    return Object.assign({}, detected, { savedCommand: saved });
  } catch (err) {
    return { applicable: false, error: err.message };
  }
});

ipcMain.handle('dev-save-run-command', async (event, payload) => {
  try {
    return saveRunCommand(payload.projectPath, payload.runCommand);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-run-start', async (event, payload) => {
  const projectPath = payload && payload.projectPath;
  const runCommand = payload && payload.runCommand;
  if (!projectPath) return { error: 'No project path' };
  if (!fs.existsSync(projectPath)) return { error: 'Project path does not exist' };

  const parsed = buildRunCommand(runCommand);
  if (!parsed) return { error: 'Invalid run command format' };

  // Stop any existing run for this sender first
  Object.keys(activeRuns).forEach(function (id) {
    const r = activeRuns[id];
    if (r.projectPath === projectPath) {
      try { killChildTree(r.child); } catch (e) {}
      delete activeRuns[id];
    }
  });

  let child;
  try {
    child = spawn(parsed.cmd, parsed.args, {
      cwd: projectPath,
      shell: true,
      windowsHide: true
    });
  } catch (err) {
    return { error: 'Failed to spawn: ' + err.message };
  }

  const runId = 'run-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
  activeRuns[runId] = { child, projectPath, command: runCommand };

  function send(p) {
    try { event.sender.send('dev-run-output', p); } catch (e) {}
  }

  child.stdout.on('data', function (data) {
    send({ runId, type: 'stdout', data: data.toString() });
  });
  child.stderr.on('data', function (data) {
    send({ runId, type: 'stderr', data: data.toString() });
  });
  child.on('error', function (err) {
    send({ runId, type: 'stderr', data: '\n[spawn error] ' + err.message + '\n' });
  });
  child.on('close', function (code) {
    delete activeRuns[runId];
    send({ runId, type: 'exit', code });
  });

  return { runId };
});

ipcMain.handle('dev-run-stop', async (event, runId) => {
  const entry = activeRuns[runId];
  if (!entry) return { success: false, error: 'No such process (may have already exited).' };
  try {
    killChildTree(entry.child);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 4 — Services ----
function runShellCapture(cmd, cwd, timeoutMs) {
  return new Promise(function (resolve) {
    if (!cmd || typeof cmd !== 'string') {
      resolve({ code: -1, stdout: '', stderr: 'Empty command' });
      return;
    }
    let child;
    try {
      child = spawn(cmd, { cwd: cwd || process.cwd(), shell: true, windowsHide: true });
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: 'spawn error: ' + err.message });
      return;
    }
    let stdout = '', stderr = '';
    let done = false;
    const t = setTimeout(function () {
      if (done) return;
      done = true;
      try { killChildTree(child); } catch (e) {}
      resolve({ code: -1, stdout, stderr: stderr + '\n[timeout after ' + timeoutMs + 'ms]', timedOut: true });
    }, timeoutMs || 15000);
    child.stdout.on('data', function (d) { stdout += d.toString(); });
    child.stderr.on('data', function (d) { stderr += d.toString(); });
    child.on('error', function (err) { stderr += '\n[error] ' + err.message; });
    child.on('close', function (code) {
      if (done) return;
      done = true;
      clearTimeout(t);
      resolve({ code, stdout, stderr });
    });
  });
}

ipcMain.handle('dev-services-load', async (event, projectPath) => {
  try {
    return loadServices(projectPath);
  } catch (err) {
    return { services: [], error: err.message };
  }
});

ipcMain.handle('dev-services-save', async (event, payload) => {
  try {
    return saveServices(payload && payload.projectPath, (payload && payload.services) || []);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-services-detect', async (event, projectPath) => {
  try {
    return { suggestions: detectSuggestedServices(projectPath) };
  } catch (err) {
    return { suggestions: [], error: err.message };
  }
});

ipcMain.handle('dev-service-action', async (event, payload) => {
  const projectPath = payload && payload.projectPath;
  const service = payload && payload.service;
  const action = payload && payload.action;
  if (!projectPath || !service || !action) return { error: 'Missing parameters' };

  const fieldMap = {
    start: 'startCommand',
    stop: 'stopCommand',
    restart: 'restartCommand',
    status: 'statusCommand'
  };
  const field = fieldMap[action];
  if (!field) return { error: 'Unknown action: ' + action };

  const cmd = service[field];
  if (!cmd) return { error: 'No ' + action + ' command defined for this service.' };

  const cwd = service.workingDirectory || projectPath;

  if (action === 'status') {
    const res = await runShellCapture(cmd, cwd, 6000);
    let state = 'unknown';
    if (res.timedOut) state = 'unknown';
    else if (res.code === 0) state = 'running';
    else if (res.code !== null && res.code !== undefined) state = 'stopped';
    else state = 'unknown';
    return {
      state: state,
      code: res.code,
      output: (res.stdout + (res.stderr ? '\n' + res.stderr : '')).trim()
    };
  }

  const res = await runShellCapture(cmd, cwd, 30000);
  return {
    success: res.code === 0,
    code: res.code,
    timedOut: !!res.timedOut,
    output: (res.stdout + (res.stderr ? '\n' + res.stderr : '')).trim()
  };
});

// ---- Developer Mode: Phase 5 — Verify ----
const activeVerifies = {}; // verifyId -> { child, projectPath, checkId }

ipcMain.handle('dev-verify-detect', async (event, projectPath) => {
  try {
    const detected = detectVerifyChecks(projectPath);
    const results = loadVerifyResults(projectPath);
    return Object.assign({}, detected, { savedResults: results });
  } catch (err) {
    return { applicable: false, error: err.message, checks: [] };
  }
});

ipcMain.handle('dev-verify-run', async (event, payload) => {
  const projectPath = payload && payload.projectPath;
  const check = payload && payload.check;
  if (!projectPath) return { error: 'No project path' };
  if (!check || !check.command) return { error: 'No check command' };

  // Stop any running verify for this project first
  Object.keys(activeVerifies).forEach(function (id) {
    const v = activeVerifies[id];
    if (v.projectPath === projectPath) {
      try { killChildTree(v.child); } catch (e) {}
      delete activeVerifies[id];
    }
  });

  let child;
  try {
    child = spawn(check.command, {
      cwd: projectPath,
      shell: true,
      windowsHide: true
    });
  } catch (err) {
    return { error: 'Failed to spawn: ' + err.message };
  }

  const verifyId = 'verify-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
  activeVerifies[verifyId] = { child, projectPath, checkId: check.id };

  function send(p) {
    try { event.sender.send('dev-verify-output', p); } catch (e) {}
  }

  child.stdout.on('data', function (data) {
    send({ verifyId, checkId: check.id, type: 'stdout', data: data.toString() });
  });
  child.stderr.on('data', function (data) {
    send({ verifyId, checkId: check.id, type: 'stderr', data: data.toString() });
  });
  child.on('error', function (err) {
    send({ verifyId, checkId: check.id, type: 'stderr', data: '\n[spawn error] ' + err.message + '\n' });
  });
   let capturedOutput = '';
  child.stdout.on('data', function (data) { capturedOutput += data.toString(); });
  child.stderr.on('data', function (data) { capturedOutput += data.toString(); });

  child.on('close', function (code) {
    delete activeVerifies[verifyId];
    let status = 'fail';
    if (code === 0) status = 'pass';
    try {
      saveVerifyResult(projectPath, check.id, {
        status: status,
        code: code,
        command: check.command,
        timestamp: new Date().toISOString()
      });
    } catch (e) {}

    // Phase 6: auto-capture into Debug Center on fail
    if (code !== 0) {
      try {
        createOrUpdateTechnicalIssue(projectPath, {
          title: 'Verify failed: ' + (check.label || check.id),
          checkId: check.id,
          command: check.command,
          output: capturedOutput,
          code: code,
          source: 'verify'
        });
      } catch (e) { /* ignore */ }
    }

    send({ verifyId, checkId: check.id, type: 'exit', code, status });
  });

  return { verifyId };
});

ipcMain.handle('dev-verify-stop', async (event, verifyId) => {
  const entry = activeVerifies[verifyId];
  if (!entry) return { success: false, error: 'No such process.' };
  try {
    killChildTree(entry.child);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-verify-clear', async (event, projectPath) => {
  try {
    return clearVerifyResults(projectPath);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 6 — Debug Center ----
ipcMain.handle('dev-issues-load', async (event, projectPath) => {
  try {
    return { issues: loadIssues(projectPath) };
  } catch (err) {
    return { issues: [], error: err.message };
  }
});

ipcMain.handle('dev-issue-add-behavioral', async (event, payload) => {
  try {
    return createBehavioralIssue(payload.projectPath, payload.issue || {});
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-issue-add-technical', async (event, payload) => {
  try {
    return createTechnicalManualIssue(payload.projectPath, payload.issue || {});
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-issue-update-status', async (event, payload) => {
  try {
    return updateIssueStatus(payload.projectPath, payload.issueId, payload.status);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-issue-delete', async (event, payload) => {
  try {
    return deleteIssue(payload.projectPath, payload.issueId);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-issues-clear', async (event, payload) => {
  try {
    return clearIssues(payload.projectPath, payload.filter || 'closed');
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-issue-ai-report', async (event, payload) => {
  try {
    return buildAiReport(payload.projectPath, payload.issueId);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 7 — Snapshots ----
ipcMain.handle('dev-snapshots-list', async (event, projectPath) => {
  try {
    return listDevSnapshots(projectPath);
  } catch (err) {
    return { snapshots: [], error: err.message };
  }
});

ipcMain.handle('dev-snapshot-create', async (event, payload) => {
  try {
    return createDevSnapshot(payload && payload.projectPath, {
      type: (payload && payload.type) || 'manual',
      note: (payload && payload.note) || '',
      reason: (payload && payload.reason) || ''
    });
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-snapshot-restore', async (event, payload) => {
  try {
    return restoreDevSnapshot(payload && payload.projectPath, payload && payload.snapshotId);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-snapshot-delete', async (event, payload) => {
  try {
    return deleteDevSnapshot(payload && payload.projectPath, payload && payload.snapshotId);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 8 — App Identity ----
ipcMain.handle('dev-identity-load', async (event, projectPath) => {
  try {
    if (!projectPath) return { error: 'No project path' };
    const saved = loadIdentity(projectPath);
    const suggested = suggestIdentity(projectPath);
    return { saved: saved, suggested: suggested };
  } catch (err) {
    return { error: err.message };
  }
});

ipcMain.handle('dev-identity-save', async (event, payload) => {
  try {
    const projectPath = payload && payload.projectPath;
    const identity = payload && payload.identity;
    if (!projectPath || !identity) return { success: false, error: 'Missing data' };

    const vId = validateAppId(identity.appId);
    if (!vId.valid) return { success: false, error: 'App ID: ' + vId.reason };
    const vVer = validateVersion(identity.version);
    if (!vVer.valid) return { success: false, error: 'Version: ' + vVer.reason };
    if (!identity.appName || !String(identity.appName).trim()) {
      return { success: false, error: 'App Name is required' };
    }

    const toSave = {
      appName: String(identity.appName).trim().slice(0, 100),
      appId: String(identity.appId).trim().slice(0, 150),
      version: String(identity.version).trim().slice(0, 50),
      publisher: String(identity.publisher || '').trim().slice(0, 150),
      logoPath: String(identity.logoPath || '').trim(),
      logoOriginalPath: String(identity.logoOriginalPath || '').trim(),
      updatedAt: new Date().toISOString()
    };
    return saveIdentity(projectPath, toSave);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-identity-choose-logo', async (event) => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Select Logo Image',
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg'] }],
      properties: ['openFile']
    });
    if (canceled || !filePaths || filePaths.length === 0) return { canceled: true };
    return { canceled: false, sourcePath: filePaths[0] };
  } catch (err) {
    return { canceled: true, error: err.message };
  }
});

ipcMain.handle('dev-identity-prepare-logo', async (event, payload) => {
  try {
    const projectPath = payload && payload.projectPath;
    const sourcePath = payload && payload.sourcePath;
    if (!projectPath || !sourcePath) return { success: false, error: 'Missing params' };
    return prepareLogo(projectPath, sourcePath);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 9 — Build / Release ----
const activeBuilds = {};

ipcMain.handle('dev-build-detect', async (event, projectPath) => {
  try {
    return detectBuildCommands(projectPath);
  } catch (err) {
    return { applicable: false, error: err.message, commands: [] };
  }
});

ipcMain.handle('dev-build-run', async (event, payload) => {
  const projectPath = payload && payload.projectPath;
  const buildCommand = payload && payload.buildCommand;
  if (!projectPath) return { error: 'No project path' };
  if (!fs.existsSync(projectPath)) return { error: 'Project path does not exist' };
  if (!buildCommand || typeof buildCommand !== 'string') return { error: 'No build command' };

  // Allow either "npm run X" or "npx electron-builder ..." forms.
  // Only accept known package-manager prefixes for safety.
  const parts = buildCommand.trim().split(/\s+/);
  const head = parts[0];
  if (['npm', 'yarn', 'pnpm', 'bun', 'npx'].indexOf(head) === -1) {
    return { error: 'Unsupported command prefix: ' + head };
  }

  // Kill any existing build for this project first
  Object.keys(activeBuilds).forEach(function (id) {
    const b = activeBuilds[id];
    if (b.projectPath === projectPath) {
      try { killChildTree(b.child); } catch (e) {}
      delete activeBuilds[id];
    }
  });

  let child;
  try {
    child = spawn(buildCommand, {
      cwd: projectPath,
      shell: true,
      windowsHide: true
    });
  } catch (err) {
    return { error: 'Failed to spawn: ' + err.message };
  }

  const buildId = 'build-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
  activeBuilds[buildId] = { child, projectPath, command: buildCommand };

  function send(p) {
    try { event.sender.send('dev-build-output', p); } catch (e) {}
  }

  child.stdout.on('data', function (data) {
    send({ buildId, type: 'stdout', data: data.toString() });
  });
  child.stderr.on('data', function (data) {
    send({ buildId, type: 'stderr', data: data.toString() });
  });
  child.on('error', function (err) {
    send({ buildId, type: 'stderr', data: '\n[spawn error] ' + err.message + '\n' });
  });
  child.on('close', function (code) {
    delete activeBuilds[buildId];
    let artifacts = [];
    if (code === 0) {
      try { artifacts = scanArtifacts(projectPath).artifacts; } catch (e) {}
    }
    send({ buildId, type: 'exit', code, artifacts });
  });

  return { buildId };
});

ipcMain.handle('dev-build-stop', async (event, buildId) => {
  const entry = activeBuilds[buildId];
  if (!entry) return { success: false, error: 'No such process.' };
  try {
    killChildTree(entry.child);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-build-scan-artifacts', async (event, projectPath) => {
  try {
    return scanArtifacts(projectPath);
  } catch (err) {
    return { artifacts: [], error: err.message };
  }
});

ipcMain.handle('dev-build-open-artifact', async (event, filePath) => {
  try {
    if (!filePath || !fs.existsSync(filePath)) return { success: false, error: 'File not found' };
    shell.showItemInFolder(filePath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-build-open-folder', async (event, folderPath) => {
  try {
    if (!folderPath || !fs.existsSync(folderPath)) return { success: false, error: 'Folder not found' };
    const err = await shell.openPath(folderPath);
    if (err) return { success: false, error: err };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Developer Mode: Phase 10 — Update System ----
ipcMain.handle('dev-update-detect', async (event, projectPath) => {
  try {
    return detectUpdaterReadiness(projectPath);
  } catch (err) {
    return { applicable: false, error: err.message };
  }
});

ipcMain.handle('dev-update-choose-releases-folder', async () => {
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog({
      title: 'Choose Releases Folder (where update artifacts will be published)',
      properties: ['openDirectory', 'createDirectory']
    });
    if (canceled || !filePaths || filePaths.length === 0) return { canceled: true };
    return { canceled: false, folder: filePaths[0] };
  } catch (err) {
    return { canceled: true, error: err.message };
  }
});

ipcMain.handle('dev-update-save-releases-folder', async (event, payload) => {
  try {
    const projectPath = payload && payload.projectPath;
    const folder = payload && payload.folder;
    if (!projectPath) return { success: false, error: 'Missing project path' };
    return saveUpdateConfig(projectPath, { releasesFolder: folder || '' });
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('dev-update-publish', async (event, payload) => {
  try {
    const projectPath = payload && payload.projectPath;
    const folder = payload && payload.releasesFolder;
    return publishToReleases(projectPath, folder);
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ---- Phase 2: Target Folder Persistence ----
const getTargetConfigPath = () => path.join(app.getPath('userData'), 'target-config.json');

ipcMain.handle('config-get-target', async () => {
  try {
    if (fs.existsSync(getTargetConfigPath())) {
      return fs.readJsonSync(getTargetConfigPath());
    }
  } catch (e) {
    console.error('Failed to read target config', e);
  }
  return null;
});

ipcMain.handle('config-set-target', async (event, targetPath) => {
  try {
    if (!targetPath || !fs.existsSync(targetPath)) {
      return { success: false, error: 'Directory does not exist.' };
    }
    
    // Check for App Maker markers (e.g., main.js, package.json)
    if (!fs.existsSync(path.join(targetPath, 'main.js')) || !fs.existsSync(path.join(targetPath, 'package.json'))) {
      return { success: false, error: 'Selected folder is not a valid App Maker project (missing main.js or package.json).' };
    }

    // Prevent targeting itself (the running working copy)
    const currentAppDir = path.dirname(app.getAppPath());
    if (path.resolve(targetPath) === path.resolve(currentAppDir)) {
      return { success: false, error: 'Cannot target the currently running Working Copy itself.' };
    }

    const config = {
      targetPath: targetPath,
      lastValidated: new Date().toISOString(),
      schemaVersion: 1
    };
    fs.ensureDirSync(path.dirname(getTargetConfigPath()));
    fs.writeJsonSync(getTargetConfigPath(), config, { spaces: 2 });
    return { success: true, config };
  } catch (e) {
    return { success: false, error: e.message };
  }
});