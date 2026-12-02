const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  parseStructure: (text) => ipcRenderer.invoke('parse-structure', text),
  generateZip: (tree) => ipcRenderer.invoke('generate-zip', tree),
  generateFolder: (payload) => ipcRenderer.invoke('generate-folder', payload),
  openFolder: () => ipcRenderer.invoke('open-folder'),
  applyChanges: (payload) => ipcRenderer.invoke('apply-changes', payload),
  rollback: (payload) => ipcRenderer.invoke('rollback', payload),
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  analyzeAIResponse: (payload) => ipcRenderer.invoke('analyze-ai-response', payload),
  applyAIOperations: (payload) => ipcRenderer.invoke('apply-ai-operations', payload),

    dev: {
    analyzeProject: (projectPath) => ipcRenderer.invoke('dev-analyze-project', projectPath),
    checkDependencies: (projectPath) => ipcRenderer.invoke('dev-check-deps', projectPath),
    installDependencies: (payload) => ipcRenderer.invoke('dev-install-deps', payload),
    stopInstall: (installId) => ipcRenderer.invoke('dev-stop-install', installId),
    onInstallOutput: (cb) => ipcRenderer.on('dev-install-output', (event, payload) => cb(payload)),

        detectRunCommands: (projectPath) => ipcRenderer.invoke('dev-detect-run-commands', projectPath),
    saveRunCommand: (payload) => ipcRenderer.invoke('dev-save-run-command', payload),
    runStart: (payload) => ipcRenderer.invoke('dev-run-start', payload),
    runStop: (runId) => ipcRenderer.invoke('dev-run-stop', runId),
    onRunOutput: (cb) => ipcRenderer.on('dev-run-output', (event, payload) => cb(payload)),

       loadServices: (projectPath) => ipcRenderer.invoke('dev-services-load', projectPath),
    saveServices: (payload) => ipcRenderer.invoke('dev-services-save', payload),
    detectServices: (projectPath) => ipcRenderer.invoke('dev-services-detect', projectPath),
    serviceAction: (payload) => ipcRenderer.invoke('dev-service-action', payload),

        detectVerify: (projectPath) => ipcRenderer.invoke('dev-verify-detect', projectPath),
    runVerify: (payload) => ipcRenderer.invoke('dev-verify-run', payload),
    stopVerify: (verifyId) => ipcRenderer.invoke('dev-verify-stop', verifyId),
    clearVerify: (projectPath) => ipcRenderer.invoke('dev-verify-clear', projectPath),
    onVerifyOutput: (cb) => ipcRenderer.on('dev-verify-output', (event, payload) => cb(payload)),

        loadIssues: (projectPath) => ipcRenderer.invoke('dev-issues-load', projectPath),
    addBehavioralIssue: (payload) => ipcRenderer.invoke('dev-issue-add-behavioral', payload),
    addTechnicalIssue: (payload) => ipcRenderer.invoke('dev-issue-add-technical', payload),
    updateIssueStatus: (payload) => ipcRenderer.invoke('dev-issue-update-status', payload),
    deleteIssue: (payload) => ipcRenderer.invoke('dev-issue-delete', payload),
    clearIssues: (payload) => ipcRenderer.invoke('dev-issues-clear', payload),
    getIssueAiReport: (payload) => ipcRenderer.invoke('dev-issue-ai-report', payload),

        listDevSnapshots: (projectPath) => ipcRenderer.invoke('dev-snapshots-list', projectPath),
    createDevSnapshot: (payload) => ipcRenderer.invoke('dev-snapshot-create', payload),
    restoreDevSnapshot: (payload) => ipcRenderer.invoke('dev-snapshot-restore', payload),
    deleteDevSnapshot: (payload) => ipcRenderer.invoke('dev-snapshot-delete', payload),

    loadIdentity: (projectPath) => ipcRenderer.invoke('dev-identity-load', projectPath),
    saveIdentity: (payload) => ipcRenderer.invoke('dev-identity-save', payload),
    chooseLogo: () => ipcRenderer.invoke('dev-identity-choose-logo'),
    prepareLogo: (payload) => ipcRenderer.invoke('dev-identity-prepare-logo', payload),

        detectBuild: (projectPath) => ipcRenderer.invoke('dev-build-detect', projectPath),
    runBuild: (payload) => ipcRenderer.invoke('dev-build-run', payload),
    stopBuild: (buildId) => ipcRenderer.invoke('dev-build-stop', buildId),
    scanArtifacts: (projectPath) => ipcRenderer.invoke('dev-build-scan-artifacts', projectPath),
    openArtifact: (filePath) => ipcRenderer.invoke('dev-build-open-artifact', filePath),
    openArtifactFolder: (folderPath) => ipcRenderer.invoke('dev-build-open-folder', folderPath),
    onBuildOutput: (cb) => ipcRenderer.on('dev-build-output', (event, payload) => cb(payload)),

    detectUpdate: (projectPath) => ipcRenderer.invoke('dev-update-detect', projectPath),
    chooseReleasesFolder: () => ipcRenderer.invoke('dev-update-choose-releases-folder'),
        saveReleasesFolder: (payload) => ipcRenderer.invoke('dev-update-save-releases-folder', payload),
    publishUpdate: (payload) => ipcRenderer.invoke('dev-update-publish', payload)
  },

  ai: {
    listProviders: () => ipcRenderer.invoke('ai-providers-list'),
    addProvider: (config) => ipcRenderer.invoke('ai-provider-add', config),
    removeProvider: (id) => ipcRenderer.invoke('ai-provider-remove', id),
    setActiveProvider: (id) => ipcRenderer.invoke('ai-provider-set-active', id),
    detectProvider: (id) => ipcRenderer.invoke('ai-provider-detect', id),
    connectProvider: (id) => ipcRenderer.invoke('ai-provider-connect', id),
    disconnectProvider: (id) => ipcRenderer.invoke('ai-provider-disconnect', id),
    listModels: (id) => ipcRenderer.invoke('ai-models-list', id),
    chat: (payload) => ipcRenderer.invoke('ai-chat', payload),
    streamChat: (payload) => ipcRenderer.invoke('ai-stream-chat', payload),
    
        onStreamChunk: (cb) => ipcRenderer.on('ai-stream-chunk', (e, p) => cb(p)),
    onStreamEnd: (cb) => ipcRenderer.on('ai-stream-end', (e, p) => cb(p)),
    onStreamError: (cb) => ipcRenderer.on('ai-stream-error', (e, p) => cb(p)),
    
            loadMemory: (path) => ipcRenderer.invoke('ai-memory-load', path),
    saveMemory: (payload) => ipcRenderer.invoke('ai-memory-save', payload),
    bootstrapMemory: (path) => ipcRenderer.invoke('ai-memory-bootstrap', path),

    // --- YE NAYA CODE YAHAN ADD KAR ---
    loadTaskHistory: (path) => ipcRenderer.invoke('ai-task-history-load', path),
    // ----------------------------------

    getContextTree: (path, rel, depth) => ipcRenderer.invoke('ai-context-tree', path, rel, depth),
    readContextFile: (path, rel) => ipcRenderer.invoke('ai-context-read', path, rel),
    searchContext: (path, query) => ipcRenderer.invoke('ai-context-search', path, query),

    agentChat: (payload) => ipcRenderer.invoke('ai-agent-chat', payload),
    onAgentEvent: (cb) => ipcRenderer.on('ai-agent-event', (e, p) => cb(p))
  }
});