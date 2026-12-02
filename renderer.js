// ============ ERROR HANDLER ============
window.addEventListener('error', function (e) {
  var msg = 'CRASH: ' + e.message + ' @ line ' + e.lineno;
  console.error(msg);
  var b = document.getElementById('error-banner');
  if (!b) {
    b = document.createElement('div');
    b.id = 'error-banner';
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;background:#c0392b;color:#fff;padding:10px;z-index:99999;font-family:monospace;';
    document.body.appendChild(b);
  }
  b.textContent = msg;
});

function $(id) { return document.getElementById(id); }
function on(el, evt, fn) { if (el) el.addEventListener(evt, fn); }

// ============ INPUT DIALOG (replaces prompt) ============
function inputDialog(title, defaultValue) {
  return new Promise(function (resolve) {
    var overlay = document.createElement('div');
    overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.55);z-index:2147483647;display:flex;align-items:center;justify-content:center;';

    var box = document.createElement('div');
    box.style.cssText = 'background:#ffffff;padding:22px 24px;border-radius:8px;min-width:380px;box-shadow:0 6px 24px rgba(0,0,0,0.4);font-family:inherit;color:#000;';

    var t = document.createElement('div');
    t.textContent = title;
    t.style.cssText = 'font-weight:bold;margin-bottom:14px;font-size:15px;color:#000;';
    box.appendChild(t);

    var input = document.createElement('input');
    input.type = 'text';
    input.value = defaultValue || '';
    input.style.cssText = 'display:block;width:100%;padding:10px 12px;box-sizing:border-box;border:1px solid #999;border-radius:4px;font-size:14px;color:#000;background:#fff;outline:none;font-family:inherit;';
    box.appendChild(input);

    var row = document.createElement('div');
    row.style.cssText = 'margin-top:16px;text-align:right;';

    var cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.style.cssText = 'margin-right:8px;padding:8px 16px;cursor:pointer;border:1px solid #999;background:#f0f0f0;color:#000;border-radius:4px;font-size:14px;font-family:inherit;';
    row.appendChild(cancelBtn);

    var okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.textContent = 'OK';
    okBtn.style.cssText = 'padding:8px 16px;background:#007acc;color:#ffffff;border:none;border-radius:4px;cursor:pointer;font-size:14px;font-family:inherit;';
    row.appendChild(okBtn);

    box.appendChild(row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    overlay.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.target === overlay) input.focus();
    });
    box.addEventListener('click', function (e) { e.stopPropagation(); });

    function done(v) {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.removeEventListener('keydown', globalKey, true);
      resolve(v);
    }

    function globalKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); done(null); }
    }
    document.addEventListener('keydown', globalKey, true);

    cancelBtn.addEventListener('click', function (e) { e.preventDefault(); done(null); });
    okBtn.addEventListener('click', function (e) { e.preventDefault(); done(input.value); });

    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); done(input.value); }
    });

    setTimeout(function () { input.focus(); input.select(); }, 20);
    setTimeout(function () { input.focus(); }, 100);
    setTimeout(function () { input.focus(); }, 300);
  });
}
// ============ STATE ============
var currentTree = null;
var originalTree = null;
var projectBasePath = null;
var selectedNodePath = null;
var selectedNode = null;
var lastSnapshotPath = null;
var aiOperations = [];
var undoStack = [];
var redoStack = [];

// ============ DOM ============
var screenPaste = $('screen-paste');
var screenProject = $('screen-project');
var screenAI = $('screen-ai-import');
var navPaste = $('nav-paste');
var navProject = $('nav-project');
var navAI = $('nav-ai');
var navDev = $('nav-dev');

var screenDev = $('screen-dev');
var devProjectPath = $('dev-project-path');
var btnDevBrowse = $('btn-dev-browse');
var btnDevRecheck = $('btn-dev-recheck');
var devError = $('dev-error');
var devResult = $('dev-result');
var devProjName = $('dev-proj-name');
var devProjPath = $('dev-proj-path');
var devTypesList = $('dev-types-list');
var devSetupSummary = $('dev-setup-summary');
var devLastProjectPath = null;
var devCurrentDeps = null;
var devInstallId = null;

var devDepsContent = $('dev-deps-content');
var devDepsActions = $('dev-deps-actions');
var btnDevInstall = $('btn-dev-install');
var btnDevStopInstall = $('btn-dev-stop-install');
var devInstallLogWrap = $('dev-install-log-wrap');
var devInstallLog = $('dev-install-log');

// Phase 3 refs
var devRunContent = $('dev-run-content');
var devRunControls = $('dev-run-controls');
var devRunSelect = $('dev-run-select');
var devRunLogWrap = $('dev-run-log-wrap');
var devRunLog = $('dev-run-log');
var devRunStatus = $('dev-run-status');
var btnDevRunStart = $('btn-dev-run-start');
var btnDevRunStop = $('btn-dev-run-stop');
var btnDevRunRestart = $('btn-dev-run-restart');

var devRunId = null;
var devRunActive = false;
var devRunCurrentCommand = null;

// Phase 4 refs
var devSvcContent = $('dev-svc-content');
var devSvcSuggestions = $('dev-svc-suggestions');
var btnDevSvcAdd = $('btn-dev-svc-add');
var btnDevSvcCheckAll = $('btn-dev-svc-checkall');
var devSvcForm = $('dev-svc-form');
var devSvcFormTitle = $('dev-svc-form-title');
var devSvcFName = $('dev-svc-f-name');
var devSvcFStart = $('dev-svc-f-start');
var devSvcFStop = $('dev-svc-f-stop');
var devSvcFRestart = $('dev-svc-f-restart');
var devSvcFStatus = $('dev-svc-f-status');
var devSvcFCwd = $('dev-svc-f-cwd');
var btnDevSvcSave = $('btn-dev-svc-save');
var btnDevSvcCancel = $('btn-dev-svc-cancel');
var devSvcLogWrap = $('dev-svc-log-wrap');
var devSvcLog = $('dev-svc-log');

var devServices = [];
var devEditingServiceId = null;
var devServiceStatus = {}; // id -> 'running' | 'stopped' | 'unknown'

// Phase 5 refs
var devVerifyContent = $('dev-verify-content');
var btnDevVerifyAll = $('btn-dev-verify-all');
var btnDevVerifyStop = $('btn-dev-verify-stop');
var btnDevVerifyClear = $('btn-dev-verify-clear');
var devVerifyLogWrap = $('dev-verify-log-wrap');
var devVerifyLog = $('dev-verify-log');

var devVerifyChecks = [];
var devVerifyResults = {}; // checkId -> 'pass' | 'fail' | 'running' | undefined
var devVerifyActive = {};  // checkId -> verifyId (currently running)
var devVerifyQueue = [];
var devVerifyRunAllMode = false;

// Phase 6 refs
var devDebugSummary = $('dev-debug-summary');
var devDebugList = $('dev-debug-list');
var devDebugForm = $('dev-debug-form');
var devDebugFormTitle = $('dev-debug-form-title');
var btnDevDebugAddBehavioral = $('btn-dev-debug-add-behavioral');
var btnDevDebugAddTechnical = $('btn-dev-debug-add-technical');
var btnDevDebugClearClosed = $('btn-dev-debug-clear-closed');
var btnDevDebugSave = $('btn-dev-debug-save');
var btnDevDebugCancel = $('btn-dev-debug-cancel');
var devDebugFTitle = $('dev-debug-f-title');
var devDebugFFile = $('dev-debug-f-file');
var devDebugFLine = $('dev-debug-f-line');
var devDebugFExpected = $('dev-debug-f-expected');
var devDebugFActual = $('dev-debug-f-actual');
var devDebugFSteps = $('dev-debug-f-steps');
var devDebugFNotes = $('dev-debug-f-notes');
var devDebugFCommand = $('dev-debug-f-command');
var devDebugFOutput = $('dev-debug-f-output');

var devIssues = [];
var devDebugFilter = 'all';
var devDebugFormMode = null; // 'behavioral' | 'technical'
var devDebugExpanded = {}; // issueId -> true

// Phase 7 refs
var devSnapList = $('dev-snap-list');
var btnDevSnapCreate = $('btn-dev-snap-create');
var btnDevSnapRefresh = $('btn-dev-snap-refresh');

var devSnapshots = [];

// Phase 8 refs
var devIdName = $('dev-id-name');
var devIdAppId = $('dev-id-appid');
var devIdVersion = $('dev-id-version');
var devIdPublisher = $('dev-id-publisher');
var devIdLogoPreview = $('dev-id-logo-preview');
var btnDevIdChooseLogo = $('btn-dev-id-choose-logo');
var btnDevIdClearLogo = $('btn-dev-id-clear-logo');
var btnDevIdSave = $('btn-dev-id-save');
var devIdStatus = $('dev-id-status');

var devIdentity = {
  appName: '',
  appId: '',
  version: '1.0.0',
  publisher: '',
  logoPath: '',
  logoOriginalPath: ''
};

// Phase 9 refs
var devBuildPrecheck = $('dev-build-precheck');
var devBuildControls = $('dev-build-controls');
var devBuildSelect = $('dev-build-select');
var devBuildLogWrap = $('dev-build-log-wrap');
var devBuildLog = $('dev-build-log');
var devBuildStatus = $('dev-build-status');
var devBuildArtifacts = $('dev-build-artifacts');
var btnDevBuildRun = $('btn-dev-build-run');
var btnDevBuildStop = $('btn-dev-build-stop');
var btnDevBuildRescan = $('btn-dev-build-rescan');

var devBuildInfo = null;
var devBuildId = null;
var devBuildArtifactsList = [];

// Phase 10 refs
var devUpdateReadiness = $('dev-update-readiness');
var devUpdateReleasesPath = $('dev-update-releases-path');
var btnDevUpdateChoose = $('btn-dev-update-choose');
var btnDevUpdatePublish = $('btn-dev-update-publish');
var btnDevUpdateOpenFolder = $('btn-dev-update-open-folder');
var devUpdateResult = $('dev-update-result');

var devUpdateInfo = null;
var inputStructure = $('input-structure');
var btnPreview = $('btn-preview');
var btnDone = $('btn-done');
var doneOptions = $('done-options');
var btnZip = $('btn-zip');
var btnFolder = $('btn-folder');
var previewTree = $('preview-tree');

var treeContainer = $('tree-container');
var fileContent = $('file-content');
var btnOpenFolder = $('btn-open-folder');
var btnSaveChanges = $('btn-save-changes');
var btnUndo = $('btn-undo');
var btnRedo = $('btn-redo');
var projectPathSpan = $('project-path');
var btnAddFolder = $('btn-add-folder');
var btnAddFile = $('btn-add-file');
var btnRename = $('btn-rename');
var btnDelete = $('btn-delete');

var aiProjectPath = $('ai-project-path');
var btnAIBrowse = $('btn-ai-browse');
var aiResponseInput = $('ai-response-input');
var btnAIAnalyze = $('btn-ai-analyze');
var aiErrors = $('ai-errors');
var aiOperationsContainer = $('ai-operations-container');
var aiOperationsList = $('ai-operations-list');
var aiOpSummary = $('ai-op-summary');
var aiSelectAll = $('ai-select-all');
var aiSelectedCount = $('ai-selected-count');
var btnAIPreview = $('btn-ai-preview');
var btnAIApplySafe = $('btn-ai-apply-safe');
var btnAIApplySelected = $('btn-ai-apply-selected');
var aiResult = $('ai-result');
var aiPreviewModal = $('ai-preview-modal');
var aiPreviewContent = $('ai-preview-content');
var aiPreviewClose = $('ai-preview-close');
var aiBackupType = $('ai-backup-type');

// ============ NAV ============
function showScreen(id) {
  [screenPaste, screenProject, screenAI, screenDev].forEach(function (s) { if (s) s.classList.remove('active'); });
  [navPaste, navProject, navAI, navDev].forEach(function (b) { if (b) b.classList.remove('active'); });
  var s = $(id); if (s) s.classList.add('active');
  if (id === 'screen-paste' && navPaste) navPaste.classList.add('active');
  if (id === 'screen-project' && navProject) navProject.classList.add('active');
  if (id === 'screen-ai-import' && navAI) navAI.classList.add('active');
  if (id === 'screen-dev' && navDev) navDev.classList.add('active');
}
on(navPaste, 'click', function () { showScreen('screen-paste'); });
on(navProject, 'click', function () { showScreen('screen-project'); });
on(navAI, 'click', function () { showScreen('screen-ai-import'); });
on(navDev, 'click', function () { showScreen('screen-dev'); });

// ============ UNDO / REDO ============
function pushUndo() {
  if (!currentTree) return;
  undoStack.push(JSON.stringify(currentTree));
  if (undoStack.length > 100) undoStack.shift();
  redoStack = [];
  updateUndoButtons();
}

function updateUndoButtons() {
  if (btnUndo) btnUndo.disabled = undoStack.length === 0;
  if (btnRedo) btnRedo.disabled = redoStack.length === 0;
}

function undo() {
  if (undoStack.length === 0) return;
  redoStack.push(JSON.stringify(currentTree));
  currentTree = JSON.parse(undoStack.pop());
  selectedNode = null;
  selectedNodePath = null;
  renderTree(treeContainer, currentTree);
  if (fileContent) { fileContent.disabled = true; fileContent.value = ''; }
  if (btnSaveChanges) btnSaveChanges.disabled = false;
  updateUndoButtons();
}

function redo() {
  if (redoStack.length === 0) return;
  undoStack.push(JSON.stringify(currentTree));
  currentTree = JSON.parse(redoStack.pop());
  selectedNode = null;
  selectedNodePath = null;
  renderTree(treeContainer, currentTree);
  if (fileContent) { fileContent.disabled = true; fileContent.value = ''; }
  if (btnSaveChanges) btnSaveChanges.disabled = false;
  updateUndoButtons();
}

on(btnUndo, 'click', undo);
on(btnRedo, 'click', redo);

// ============ TREE ============
function renderTree(container, tree) {
  if (!container) return;
  container.innerHTML = '';
  var ul = document.createElement('ul');
  ul.className = 'tree-root';
  renderNodes(ul, tree, []);
  container.appendChild(ul);
}

function renderNodes(ul, nodes, pathPrefix) {
  if (!nodes) return;
  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    var path = pathPrefix.concat([i]);
    var li = document.createElement('li');
    li.className = 'tree-node';

    var label = document.createElement('span');
    label.className = 'node-label ' + node.type;
    if (selectedNodePath && pathsEqual(selectedNodePath, path)) label.classList.add('selected');
    label.textContent = node.name;
    label.setAttribute('data-path', JSON.stringify(path));
    li.appendChild(label);

    if (node.type === 'folder') {
      var childUl = document.createElement('ul');
      if (node.children && node.children.length > 0) renderNodes(childUl, node.children, path);
      li.appendChild(childUl);
    }
    ul.appendChild(li);
  }
}

function pathsEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

function getNodeByPath(tree, path) {
  if (!tree || !path) return null;
  var node = null, arr = tree;
  for (var i = 0; i < path.length; i++) {
    if (!arr || arr[path[i]] === undefined) return null;
    node = arr[path[i]];
    arr = node.children || [];
  }
  return node;
}

on(treeContainer, 'click', function (e) {
  var label = e.target.closest('.node-label');
  if (!label || !treeContainer.contains(label)) return;
  e.stopPropagation();
  var path;
  try { path = JSON.parse(label.getAttribute('data-path') || '[]'); }
  catch (err) { return; }
  if (!currentTree) return;
  var node = getNodeByPath(currentTree, path);
  if (!node) return;

  document.querySelectorAll('.node-label').forEach(function (el) { el.classList.remove('selected'); });
  label.classList.add('selected');
  selectedNode = node;
  selectedNodePath = path;

  if (node.type === 'file' && fileContent) {
    fileContent.disabled = false;
    fileContent.value = node.content || '';
  } else if (fileContent) {
    fileContent.disabled = true;
    fileContent.value = '';
  }
});

// ============ STRUCTURE GEN ============
on(btnPreview, 'click', async function () {
  if (!inputStructure) return;
  var text = inputStructure.value;
  if (!text.trim()) { alert('Paste structure first.'); return; }
  try {
    currentTree = await window.api.parseStructure(text);
    renderTree(previewTree, currentTree);
    if (btnDone) btnDone.disabled = false;
  } catch (err) { alert('Parse error: ' + err.message); }
});

on(btnDone, 'click', function () {
  if (!currentTree) { alert('Preview first.'); return; }
  if (doneOptions) doneOptions.style.display = 'block';
});

on(btnZip, 'click', async function () {
  if (!currentTree) return;
  var result = await window.api.generateZip(currentTree);
  if (result && result.success) alert('ZIP saved:\n' + result.path);
});

on(btnFolder, 'click', async function () {
  if (!currentTree || currentTree.length === 0) { alert('Preview first.'); return; }
  var defaultName = (currentTree.length === 1 && currentTree[0].type === 'folder')
    ? currentTree[0].name : 'project';
  var name = await inputDialog('Folder name:', defaultName);
  if (!name || !name.trim()) return;
  try {
    var result = await window.api.generateFolder({ tree: currentTree, folderName: name.trim() });
    if (result && result.success) alert('Saved:\n' + result.path);
    else alert('Save cancelled' + (result && result.error ? ': ' + result.error : ''));
  } catch (err) { alert('Save error: ' + err.message); }
});

// ============ PROJECT EDITOR ============
on(btnOpenFolder, 'click', async function () {
  var data = await window.api.openFolder();
  if (!data) return;
  projectBasePath = data.path;
  currentTree = data.tree;
  originalTree = JSON.parse(JSON.stringify(data.tree));
  selectedNode = null;
  selectedNodePath = null;
  undoStack = [];
  redoStack = [];
  updateUndoButtons();
  if (projectPathSpan) projectPathSpan.textContent = 'Project: ' + data.path;
  showScreen('screen-project');
  renderTree(treeContainer, currentTree);
  if (btnSaveChanges) btnSaveChanges.disabled = true;
  if (fileContent) { fileContent.disabled = true; fileContent.value = ''; }
});

on(btnSaveChanges, 'click', async function () {
  if (!projectBasePath || !currentTree) return;
  var result = await window.api.applyChanges({
    basePath: projectBasePath, oldTree: originalTree, newTree: currentTree
  });
  if (result.success) {
    originalTree = JSON.parse(JSON.stringify(currentTree));
    lastSnapshotPath = result.snapshotPath;
    alert('Changes saved.\n' + result.snapshotPath);
    if (btnSaveChanges) btnSaveChanges.disabled = true;
  } else {
    alert('Error: ' + result.error);
  }
});

// +Folder
on(btnAddFolder, 'click', async function () {
  if (!currentTree) { alert('Open a project first.'); return; }
  var parentArr, parentPath;
  if (!selectedNode) { parentArr = currentTree; parentPath = []; }
  else if (selectedNode.type === 'folder') {
    if (!selectedNode.children) selectedNode.children = [];
    parentArr = selectedNode.children; parentPath = selectedNodePath;
  } else { alert('Select a folder (or nothing for root).'); return; }

  var name = await inputDialog('New folder name:', '');
  if (!name || !name.trim()) return;
  var trimmed = name.trim();
  if (parentArr.some(function (c) { return c.name === trimmed; })) {
    alert('"' + trimmed + '" already exists.');
    return;
  }
  pushUndo();
  parentArr.push({ name: trimmed, type: 'folder', children: [] });
  selectedNode = parentArr[parentArr.length - 1];
  selectedNodePath = parentPath.concat([parentArr.length - 1]);
  renderTree(treeContainer, currentTree);
  if (btnSaveChanges) btnSaveChanges.disabled = false;
});

// +File
on(btnAddFile, 'click', async function () {
  if (!currentTree) { alert('Open a project first.'); return; }
  var parentArr, parentPath;
  if (!selectedNode) { parentArr = currentTree; parentPath = []; }
  else if (selectedNode.type === 'folder') {
    if (!selectedNode.children) selectedNode.children = [];
    parentArr = selectedNode.children; parentPath = selectedNodePath;
  } else { alert('Select a folder (or nothing for root).'); return; }

  var name = await inputDialog('New file name (with extension):', '');
  if (!name || !name.trim()) return;
  var trimmed = name.trim();
  if (parentArr.some(function (c) { return c.name === trimmed; })) {
    alert('"' + trimmed + '" already exists.');
    return;
  }
  pushUndo();
  var newNode = { name: trimmed, type: 'file', content: '' };
  parentArr.push(newNode);
  selectedNode = newNode;
  selectedNodePath = parentPath.concat([parentArr.length - 1]);
  renderTree(treeContainer, currentTree);
  if (btnSaveChanges) btnSaveChanges.disabled = false;
  if (fileContent) { fileContent.disabled = false; fileContent.value = ''; }
});

// Rename
on(btnRename, 'click', async function () {
  if (!selectedNode || !selectedNodePath || selectedNodePath.length === 0) {
    alert('Select a node first.'); return;
  }
  var newName = await inputDialog('New name:', selectedNode.name);
  if (!newName || !newName.trim() || newName === selectedNode.name) return;
  var trimmed = newName.trim();

  var parentArr = selectedNodePath.length === 1
    ? currentTree
    : getNodeByPath(currentTree, selectedNodePath.slice(0, -1)).children;

  if (parentArr.some(function (n) { return n !== selectedNode && n.name === trimmed; })) {
    alert('Sibling "' + trimmed + '" already exists.'); return;
  }
  pushUndo();
  selectedNode.name = trimmed;
  renderTree(treeContainer, currentTree);
  if (btnSaveChanges) btnSaveChanges.disabled = false;
});

// Delete
on(btnDelete, 'click', function () {
  if (!selectedNode || !selectedNodePath || selectedNodePath.length === 0) {
    alert('Select a node first.'); return;
  }
  if (!confirm('Delete "' + selectedNode.name + '"?')) return;

  var parentArr = selectedNodePath.length === 1
    ? currentTree
    : getNodeByPath(currentTree, selectedNodePath.slice(0, -1)).children;

  pushUndo();
  parentArr.splice(selectedNodePath[selectedNodePath.length - 1], 1);
  selectedNode = null;
  selectedNodePath = null;
  if (fileContent) { fileContent.disabled = true; fileContent.value = ''; }
  renderTree(treeContainer, currentTree);
  if (btnSaveChanges) btnSaveChanges.disabled = false;
});

// File content edit — push undo on focus, not per keystroke
var fileEditSnapshotted = false;
on(fileContent, 'focus', function () {
  fileEditSnapshotted = false;
});
on(fileContent, 'input', function () {
  if (selectedNode && selectedNode.type === 'file') {
    if (!fileEditSnapshotted) {
      pushUndo();
      fileEditSnapshotted = true;
    }
    selectedNode.content = fileContent.value;
    if (btnSaveChanges) btnSaveChanges.disabled = false;
  }
});

// ============ AI IMPORT (unchanged) ============
on(btnAIBrowse, 'click', async function () {
  var folder = await window.api.selectFolder();
  if (folder && aiProjectPath) aiProjectPath.value = folder;
});

on(btnAIAnalyze, 'click', async function () {
  if (aiErrors) aiErrors.style.display = 'none';
  if (aiResult) aiResult.style.display = 'none';
  var text = aiResponseInput ? aiResponseInput.value : '';
  if (!text.trim()) { alert('Paste response.'); return; }
  if (!aiProjectPath || !aiProjectPath.value) { alert('Select target folder.'); return; }
  try {
    var result = await window.api.analyzeAIResponse({ text: text, basePath: aiProjectPath.value });
    aiOperations = result.operations || [];
    if (result.errors && result.errors.length > 0 && aiErrors) {
      aiErrors.style.display = 'block';
      aiErrors.innerHTML = result.errors.map(function (e) {
        return '<div>❌ ' + escapeHtml(e.reason) + '</div>';
      }).join('');
    }
    if (aiOperations.length === 0) {
      if (aiErrors) { aiErrors.style.display = 'block'; aiErrors.innerHTML = '❌ No operations detected.'; }
      if (aiOperationsContainer) aiOperationsContainer.style.display = 'none';
      return;
    }
    displayAIOperations(aiOperations, result.summary);
    if (aiOperationsContainer) aiOperationsContainer.style.display = 'block';
    if (btnAIApplySafe) btnAIApplySafe.disabled = !aiOperations.some(function (o) { return o.status === 'ready'; });
    if (btnAIApplySelected) btnAIApplySelected.disabled = true;
  } catch (err) {
    if (aiErrors) { aiErrors.style.display = 'block'; aiErrors.textContent = 'Analysis error: ' + err.message; }
  }
});

function displayAIOperations(ops, summary) {
  if (!aiOperationsList) return;
  aiOperationsList.innerHTML = '';
  var s = summary || { total: ops.length, ready: 0, needsReview: 0, failed: 0, ambiguous: 0 };
  if (aiOpSummary) aiOpSummary.textContent = '— ' + s.total + ' total | ' + s.ready + ' ready | ' + s.needsReview + ' review | ' + s.ambiguous + ' ambiguous | ' + s.failed + ' failed';

  ops.forEach(function (op) {
    op.selected = op.status === 'ready';
    var div = document.createElement('div');
    div.className = 'operation-item status-' + op.status;

    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = op.selected;
    cb.disabled = op.status !== 'ready';
    cb.addEventListener('change', function () { op.selected = cb.checked; updateSelectedCount(); });
    div.appendChild(cb);

    var st = document.createElement('span');
    st.className = 'op-status';
    st.textContent = statusToIcon(op.status);
    div.appendChild(st);

    var ty = document.createElement('span');
    ty.className = 'op-type';
    ty.textContent = op.type || '???';
    div.appendChild(ty);

    var p = document.createElement('span');
    p.className = 'op-path';
    if (op.type === 'RENAME_FILE' || op.type === 'MOVE_FILE' ||
        op.type === 'RENAME_FOLDER' || op.type === 'MOVE_FOLDER') {
      p.textContent = (op.from || '?') + ' → ' + (op.to || '?');
    } else {
      p.textContent = op.path || '?';
    }
    div.appendChild(p);

    if (op.reason) {
      var r = document.createElement('div');
      r.className = 'op-reason';
      r.textContent = op.reason;
      div.appendChild(r);
    }
    aiOperationsList.appendChild(div);
  });
  updateSelectedCount();
}

function statusToIcon(s) {
  if (s === 'ready') return '✓';
  if (s === 'needs_review') return '⚠';
  if (s === 'ambiguous') return '⚠';
  if (s === 'failed') return '✗';
  return '?';
}

function updateSelectedCount() {
  var n = aiOperations.filter(function (o) { return o.selected && o.status === 'ready'; }).length;
  var total = aiOperations.filter(function (o) { return o.status === 'ready'; }).length;
  if (aiSelectedCount) aiSelectedCount.textContent = n + ' of ' + total + ' ready selected';
  if (btnAIApplySelected) btnAIApplySelected.disabled = n === 0;
}

on(aiSelectAll, 'change', function () {
  var val = aiSelectAll.checked;
  aiOperations.forEach(function (o) { if (o.status === 'ready') o.selected = val; });
  if (aiOperationsList) {
    var items = aiOperationsList.querySelectorAll('.operation-item');
    items.forEach(function (item, idx) {
      var op = aiOperations[idx];
      var cb = item.querySelector('input[type="checkbox"]');
      if (cb && op.status === 'ready') cb.checked = val;
    });
  }
  updateSelectedCount();
});

on(btnAIPreview, 'click', function () {
  var selected = aiOperations.filter(function (o) { return o.selected; });
  if (selected.length === 0) { alert('No ops selected.'); return; }
  var html = '';
  selected.forEach(function (op) {
    html += '<h4>' + statusToIcon(op.status) + ' ' + op.type + '</h4>';
    if (op.type === 'RENAME_FILE' || op.type === 'MOVE_FILE' ||
        op.type === 'RENAME_FOLDER' || op.type === 'MOVE_FOLDER') {
      html += '<p><b>From:</b> ' + escapeHtml(op.from || '') + '<br><b>To:</b> ' + escapeHtml(op.to || '') + '</p>';
    } else {
      html += '<p><b>File:</b> ' + escapeHtml(op.path || '') + '</p>';
    }
    if (op.target) html += '<p><b>Target:</b></p><pre><code>' + escapeHtml(op.target) + '</code></pre>';
    if (op.replaceWith) html += '<p><b>Replace With:</b></p><pre><code>' + escapeHtml(op.replaceWith) + '</code></pre>';
    if (op.anchor) html += '<p><b>Anchor:</b></p><pre><code>' + escapeHtml(op.anchor) + '</code></pre>';
    if (op.code) html += '<p><b>Code:</b></p><pre><code>' + escapeHtml(op.code) + '</code></pre>';
  });
  if (aiPreviewContent) aiPreviewContent.innerHTML = html;
  if (aiPreviewModal) aiPreviewModal.style.display = 'block';
});

on(aiPreviewClose, 'click', function () {
  if (aiPreviewModal) aiPreviewModal.style.display = 'none';
});

on(btnAIApplySafe, 'click', function () {
  applyOperations(aiOperations.filter(function (o) { return o.status === 'ready'; }));
});
on(btnAIApplySelected, 'click', function () {
  applyOperations(aiOperations.filter(function (o) { return o.selected && o.status === 'ready'; }));
});

async function applyOperations(ops) {
  if (ops.length === 0) { alert('No operations.'); return; }
  var hasDel = ops.some(function (o) { return o.type === 'DELETE_FILE' || o.type === 'DELETE_FOLDER'; });
  var msg = hasDel
    ? '⚠ DELETIONS detected. Backup first. Proceed?'
    : 'Apply ' + ops.length + ' operation(s)? Backup first.';
  if (!confirm(msg)) return;

  if (btnAIApplySafe) btnAIApplySafe.disabled = true;
  if (btnAIApplySelected) btnAIApplySelected.disabled = true;
  try {
    var result = await window.api.applyAIOperations({
      basePath: aiProjectPath.value,
      operations: ops,
      backupType: aiBackupType ? aiBackupType.value : 'zip'
    });
    if (aiResult) {
      aiResult.style.display = 'block';
      if (result.success) {
        var ok = result.results.filter(function (r) { return r.success; }).length;
        var failed = result.results.filter(function (r) { return !r.success && !r.skipped; }).length;
        var m = '✓ Backup: ' + result.snapshotPath + '\n✓ Applied: ' + ok;
        if (failed > 0) m += '\n✗ Failed: ' + failed;
        aiResult.textContent = m;
        if (projectBasePath === aiProjectPath.value) {
          var data = await window.api.openFolder();
          if (data) {
            currentTree = data.tree;
            originalTree = JSON.parse(JSON.stringify(data.tree));
            renderTree(treeContainer, currentTree);
          }
        }
      } else {
        aiResult.textContent = '✗ Error: ' + result.error;
      }
    }
  } catch (err) {
    if (aiResult) { aiResult.style.display = 'block'; aiResult.textContent = '✗ ' + err.message; }
  } finally {
    if (btnAIApplySafe) btnAIApplySafe.disabled = false;
    if (btnAIApplySelected) btnAIApplySelected.disabled = false;
  }
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ============ DEVELOPER MODE (Phase 1) ============
var DEV_STATUS_ICON = {
  detected:   '✅',
  'not-found': '❌',
  unknown:    '⚠',
  none:       '⚪'
};

function renderDevSetup(setup) {
  if (!devSetupSummary) return;
  devSetupSummary.innerHTML = '';
  var order = ['runtime', 'packageManager', 'dependencies', 'configuration', 'services'];
  var labels = {
    runtime: 'Runtime',
    packageManager: 'Package Manager',
    dependencies: 'Dependencies',
    configuration: 'Configuration',
    services: 'Services'
  };
  order.forEach(function (key) {
    var item = setup[key];
    if (!item) return;
    var row = document.createElement('div');
    row.className = 'dev-setup-line';

    var icon = document.createElement('span');
    icon.className = 'status-icon';
    icon.textContent = DEV_STATUS_ICON[item.status] || '•';
    row.appendChild(icon);

    var lbl = document.createElement('span');
    lbl.className = 'setup-label';
    lbl.textContent = labels[key] || key;
    row.appendChild(lbl);

    var det = document.createElement('span');
    det.className = 'setup-detail';
    det.textContent = item.label + (item.detail ? ' — ' + item.detail : '');
    row.appendChild(det);

    devSetupSummary.appendChild(row);
  });
}

function renderDevResult(data) {
  if (!data || !data.exists) {
    if (devResult) devResult.style.display = 'none';
    if (devError) {
      devError.style.display = 'block';
      devError.textContent = '❌ ' + (data && data.error ? data.error : 'Cannot analyze project');
    }
    return;
  }
  if (devError) devError.style.display = 'none';
  if (devResult) devResult.style.display = 'block';

  if (devProjName) devProjName.textContent = data.name || '—';
  if (devProjPath) devProjPath.textContent = data.path || '—';

  if (devTypesList) {
    devTypesList.innerHTML = '';
    (data.types || []).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t.label + ' (confidence: ' + t.confidence + ')';
      devTypesList.appendChild(li);
    });
  }

  renderDevSetup(data.setup || {});
}

async function runDevAnalysis(pathStr) {
  if (!pathStr) return;
  devLastProjectPath = pathStr;
  if (devProjectPath) devProjectPath.value = pathStr;
  if (btnDevRecheck) btnDevRecheck.disabled = false;
  if (devError) devError.style.display = 'none';
  try {
    var data = await window.api.dev.analyzeProject(pathStr);
    renderDevResult(data);
    // Phase 2: also check dependencies
    await runDevDepCheck(pathStr);
    // Phase 3: also detect run commands
    await runDevRunDetect(pathStr);
    // Phase 4: also load services
    await loadDevServices(pathStr);
    // Phase 5: also detect verify checks
    await loadDevVerify(pathStr);
    // Phase 6: also load issues
    await loadDevDebug(pathStr);
    // Phase 7: also load snapshots
    await loadDevSnapshots(pathStr);
    // Phase 8: also load identity
    await loadDevIdentity(pathStr);
    // Phase 9: also detect build commands + scan artifacts
    await loadDevBuild(pathStr);
    // Phase 10: also detect update readiness
    await loadDevUpdate(pathStr);
    
        // AI Phase 2: Auto-bootstrap AI Memory if it doesn't exist
    const existingMem = await window.api.ai.loadMemory(pathStr);
    if (!existingMem) {
      console.log('Creating initial AI memory for project...');
      await window.api.ai.bootstrapMemory(pathStr);
    }
    
     // Show AI memory badge
    var memBadge = document.getElementById('ai-memory-badge');
    if (memBadge) memBadge.style.display = 'inline-block';
    
    // --- YE NAYA CODE YAHAN ADD KAR ---
    await loadTaskHistory();
    // ----------------------------------
    
  } catch (err) {
    renderDevResult({ exists: false, error: err.message });
  }
}
// ============ DEVELOPER MODE: RUN PROJECT (Phase 3) ============
function setRunStatus(state, label) {
  if (!devRunStatus) return;
  devRunStatus.className = 'dev-run-status ' + state;
  devRunStatus.textContent = label;
}

async function runDevRunDetect(pathStr) {
  if (!devRunContent) return;
  devRunContent.innerHTML = '<em style="color:#888;">Checking...</em>';
  try {
    var res = await window.api.dev.detectRunCommands(pathStr);
    renderRunCard(res);
  } catch (err) {
    if (devRunContent) devRunContent.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
    if (devRunControls) devRunControls.style.display = 'none';
  }
}

function renderRunCard(res) {
  if (!res || res.error) {
    if (devRunContent) devRunContent.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml((res && res.error) || 'Cannot detect run commands.') + '</div>';
    if (devRunControls) devRunControls.style.display = 'none';
    return;
  }
  if (!res.applicable) {
    if (devRunContent) devRunContent.innerHTML = '<div style="color:#888;">' + escapeHtml(res.reason || 'Run commands not applicable.') + '</div>';
    if (devRunControls) devRunControls.style.display = 'none';
    return;
  }
  if (!res.commands || res.commands.length === 0) {
    if (devRunContent) devRunContent.innerHTML = '<div style="color:#888;">No scripts found in package.json.</div>';
    if (devRunControls) devRunControls.style.display = 'none';
    return;
  }

  if (devRunContent) devRunContent.innerHTML = '';
  if (devRunControls) devRunControls.style.display = 'block';

  // Fill dropdown
  if (devRunSelect) {
    devRunSelect.innerHTML = '';
    res.commands.forEach(function (c) {
      var opt = document.createElement('option');
      opt.value = c.command;
      opt.textContent = c.command + (c.recommended ? '  ⭐' : '') + '   — ' + c.script;
      devRunSelect.appendChild(opt);
    });
    // Prefer saved command, else first recommended, else first
    var toSelect = null;
    if (res.savedCommand) {
      for (var i = 0; i < devRunSelect.options.length; i++) {
        if (devRunSelect.options[i].value === res.savedCommand) { toSelect = i; break; }
      }
    }
    if (toSelect === null) {
      // find first recommended
      for (var j = 0; j < res.commands.length; j++) {
        if (res.commands[j].recommended) { toSelect = j; break; }
      }
    }
    if (toSelect === null) toSelect = 0;
    devRunSelect.selectedIndex = toSelect;
  }

  // Reset button state
  if (btnDevRunStart) btnDevRunStart.disabled = false;
  if (btnDevRunStop) btnDevRunStop.disabled = true;
  if (btnDevRunRestart) btnDevRunRestart.disabled = true;
  setRunStatus('stopped', '⚪ Stopped');
}

// ---------- Run / Stop / Restart actions ----------
async function startDevRun() {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  if (!devRunSelect) return;
  var cmd = devRunSelect.value;
  if (!cmd) { alert('No run command selected.'); return; }

  var confirmMsg = 'Run the following command?\n\n' +
    '  ' + cmd + '\n\n' +
    'Working directory:\n  ' + devLastProjectPath + '\n\n' +
    'The process will run until you stop it.';
  if (!confirm(confirmMsg)) return;

  // Remember choice
  devRunCurrentCommand = cmd;
  try { await window.api.dev.saveRunCommand({ projectPath: devLastProjectPath, runCommand: cmd }); } catch (e) {}

  if (devRunLogWrap) devRunLogWrap.style.display = 'block';
  if (devRunLog) devRunLog.textContent = '$ ' + cmd + '\n\n';
  setRunStatus('starting', '🟡 Starting...');
  if (btnDevRunStart) btnDevRunStart.disabled = true;
  if (btnDevRunStop) btnDevRunStop.disabled = false;
  if (btnDevRunRestart) btnDevRunRestart.disabled = false;

  try {
    var result = await window.api.dev.runStart({
      projectPath: devLastProjectPath,
      runCommand: cmd
    });
    if (result && result.runId) {
      devRunId = result.runId;
      devRunActive = true;
      setRunStatus('running', '🟢 Running');
    } else {
      if (devRunLog) devRunLog.textContent += '\n[Failed to start] ' + ((result && result.error) || 'unknown') + '\n';
      setRunStatus('failed', '🔴 Failed');
      if (btnDevRunStart) btnDevRunStart.disabled = false;
      if (btnDevRunStop) btnDevRunStop.disabled = true;
      if (btnDevRunRestart) btnDevRunRestart.disabled = true;
      devRunActive = false;
    }
  } catch (err) {
    if (devRunLog) devRunLog.textContent += '\n[Exception] ' + err.message + '\n';
    setRunStatus('failed', '🔴 Failed');
    if (btnDevRunStart) btnDevRunStart.disabled = false;
    if (btnDevRunStop) btnDevRunStop.disabled = true;
    if (btnDevRunRestart) btnDevRunRestart.disabled = true;
    devRunActive = false;
  }
}

on(btnDevRunStart, 'click', startDevRun);

on(btnDevRunStop, 'click', async function () {
  if (!devRunId) { return; }
  if (!confirm('Stop the running project?')) return;
  try {
    var r = await window.api.dev.runStop(devRunId);
    if (r && !r.success) {
      if (devRunLog) devRunLog.textContent += '\n[Stop failed] ' + (r.error || 'unknown') + '\n';
    }
    // Status will update on 'exit' event from main
  } catch (err) {
    if (devRunLog) devRunLog.textContent += '\n[Stop exception] ' + err.message + '\n';
  }
});

on(btnDevRunRestart, 'click', async function () {
  if (!devRunId) { return; }
  if (!confirm('Restart the running project?')) return;
  try {
    await window.api.dev.runStop(devRunId);
    // Wait a moment, then start again
    setTimeout(function () {
      startDevRun();
    }, 500);
  } catch (err) {
    if (devRunLog) devRunLog.textContent += '\n[Restart exception] ' + err.message + '\n';
  }
});

// ---------- Streaming listener (Phase 3: Run output) ----------
if (window.api && window.api.dev && window.api.dev.onRunOutput) {
  window.api.dev.onRunOutput(function (payload) {
    if (!payload) return;
    if (devRunId && payload.runId !== devRunId) return;

    if (payload.type === 'exit') {
      if (devRunLog) {
        devRunLog.textContent += '\n[Process exited with code ' + payload.code + ']\n';
        devRunLog.scrollTop = devRunLog.scrollHeight;
      }
      if (payload.code === 0 || payload.code === null) {
        setRunStatus('stopped', '⚪ Stopped');
      } else {
        setRunStatus('failed', '🔴 Exited (code ' + payload.code + ')');
      }
      if (btnDevRunStart) btnDevRunStart.disabled = false;
      if (btnDevRunStop) btnDevRunStop.disabled = true;
      if (btnDevRunRestart) btnDevRunRestart.disabled = true;
      devRunActive = false;
      devRunId = null;
    } else {
      if (devRunLog) {
        devRunLog.textContent += payload.data || '';
        devRunLog.scrollTop = devRunLog.scrollHeight;
      }
    }
  });
}

// ============ DEVELOPER MODE: DEPENDENCIES (Phase 2) ============
async function runDevDepCheck(pathStr) {
  if (!devDepsContent) return;
  devDepsContent.innerHTML = '<em style="color:#888;">Checking...</em>';
  try {
    var deps = await window.api.dev.checkDependencies(pathStr);
    devCurrentDeps = deps;
    renderDepsCard(deps);
  } catch (err) {
    devCurrentDeps = null;
    devDepsContent.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
    if (btnDevInstall) btnDevInstall.disabled = true;
  }
}

function renderDepsCard(deps) {
  if (!devDepsContent) return;
  if (!deps || deps.error) {
    devDepsContent.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml((deps && deps.error) || 'Cannot check dependencies.') + '</div>';
    if (btnDevInstall) btnDevInstall.disabled = true;
    return;
  }
  if (!deps.applicable) {
    devDepsContent.innerHTML = '<div style="color:#888;">' + escapeHtml(deps.reason || 'Not applicable for this project type.') + '</div>';
    if (devDepsActions) devDepsActions.style.display = 'none';
    return;
  }
  if (devDepsActions) devDepsActions.style.display = 'flex';

  var html = '';
  html += '<div class="dev-setup-line"><span class="status-icon">📦</span><span class="setup-label">Package Manager</span><span class="setup-detail">' + escapeHtml(deps.packageManager) + '</span></div>';
  html += '<div class="dev-setup-line"><span class="status-icon">📊</span><span class="setup-label">Total declared</span><span class="setup-detail">' + deps.total + '</span></div>';
  html += '<div class="dev-setup-line"><span class="status-icon">✅</span><span class="setup-label">Installed</span><span class="setup-detail">' + deps.installed.length + '</span></div>';
  var missingIcon = deps.missing.length === 0 ? '✅' : '⚠';
  html += '<div class="dev-setup-line"><span class="status-icon">' + missingIcon + '</span><span class="setup-label">Missing</span><span class="setup-detail">' + deps.missing.length + '</span></div>';

  if (deps.missing.length > 0) {
    html += '<div style="margin-top:10px;"><b style="font-size:13px;">Missing packages (' + deps.missing.length + '):</b><ul class="dev-missing-list">';
    deps.missing.forEach(function (p) {
      html += '<li>' + escapeHtml(p) + '</li>';
    });
    html += '</ul></div>';
  } else if (deps.total > 0) {
    html += '<div style="margin-top:10px; color:#2e7d32; font-size:13px;">✓ All declared dependencies appear to be installed.</div>';
  }

  devDepsContent.innerHTML = html;

  if (btnDevInstall) btnDevInstall.disabled = false;
  if (btnDevStopInstall) btnDevStopInstall.disabled = true;
}

on(btnDevBrowse, 'click', async function () {
  var folder = await window.api.selectFolder();
  if (folder) await runDevAnalysis(folder);
});

on(btnDevRecheck, 'click', async function () {
  if (devLastProjectPath) await runDevAnalysis(devLastProjectPath);
});

// ---- Phase 2: Install / Stop ----
on(btnDevInstall, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  if (!devCurrentDeps || !devCurrentDeps.applicable) { alert('Dependencies not applicable for this project.'); return; }

  var pm = devCurrentDeps.packageManager || 'npm';
  var commandPreview = pm + ' install';

  var confirmMsg = 'Run the following command?\n\n' +
    '  ' + commandPreview + '\n\n' +
    'Working directory:\n  ' + devLastProjectPath + '\n\n' +
    'This will download packages from the internet and write to node_modules/. Proceed?';
  if (!confirm(confirmMsg)) return;

  if (devInstallLog) devInstallLog.textContent = '';
  if (devInstallLogWrap) devInstallLogWrap.style.display = 'block';
  if (btnDevInstall) btnDevInstall.disabled = true;
  if (btnDevStopInstall) btnDevStopInstall.disabled = false;

  try {
    var result = await window.api.dev.installDependencies({
      projectPath: devLastProjectPath,
      packageManager: pm
    });
    if (result && result.installId) {
      devInstallId = result.installId;
      if (devInstallLog) devInstallLog.textContent = '$ ' + commandPreview + '\n\n';
    } else {
      if (devInstallLog) devInstallLog.textContent = '[Failed to start] ' + ((result && result.error) || 'unknown error') + '\n';
      if (btnDevInstall) btnDevInstall.disabled = false;
      if (btnDevStopInstall) btnDevStopInstall.disabled = true;
    }
  } catch (err) {
    if (devInstallLog) devInstallLog.textContent = '[Exception] ' + err.message + '\n';
    if (btnDevInstall) btnDevInstall.disabled = false;
    if (btnDevStopInstall) btnDevStopInstall.disabled = true;
  }
});

on(btnDevStopInstall, 'click', async function () {
  if (!devInstallId) return;
  if (!confirm('Stop the running install process?')) return;
  try {
    var r = await window.api.dev.stopInstall(devInstallId);
    if (r && !r.success) alert('Stop failed: ' + (r.error || 'unknown'));
  } catch (err) {
    alert('Stop failed: ' + err.message);
  }
});

// ---- Streaming listener (Phase 2: Install output) ----
if (window.api && window.api.dev && window.api.dev.onInstallOutput) {
  window.api.dev.onInstallOutput(function (payload) {
    if (!payload) return;
    if (devInstallId && payload.installId !== devInstallId) return;

    if (payload.type === 'exit') {
      if (devInstallLog) {
        devInstallLog.textContent += '\n[Process exited with code ' + payload.code + ']\n';
        devInstallLog.scrollTop = devInstallLog.scrollHeight;
      }
      if (btnDevInstall) btnDevInstall.disabled = false;
      if (btnDevStopInstall) btnDevStopInstall.disabled = true;
      devInstallId = null;
      setTimeout(function () {
        if (devLastProjectPath) runDevDepCheck(devLastProjectPath);
      }, 600);
    } else {
      if (devInstallLog) {
        devInstallLog.textContent += payload.data || '';
        devInstallLog.scrollTop = devInstallLog.scrollHeight;
      }
    }
  });
}

// ============ DEVELOPER MODE: SERVICES (Phase 4) ============
async function loadDevServices(pathStr) {
  if (!devSvcContent) return;
  devSvcContent.innerHTML = '<em style="color:#888;">Loading...</em>';
  devServiceStatus = {};
  try {
    var res = await window.api.dev.loadServices(pathStr);
    devServices = (res && res.services) || [];
    renderServicesCard();

    try {
      var sugRes = await window.api.dev.detectServices(pathStr);
      renderServiceSuggestions((sugRes && sugRes.suggestions) || []);
    } catch (e) {
      renderServiceSuggestions([]);
    }
  } catch (err) {
    devSvcContent.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
  }
}

function renderServiceSuggestions(suggestions) {
  if (!devSvcSuggestions) return;
  if (!suggestions || suggestions.length === 0) {
    devSvcSuggestions.style.display = 'none';
    devSvcSuggestions.innerHTML = '';
    return;
  }
  devSvcSuggestions.style.display = 'block';
  devSvcSuggestions.innerHTML = '<div style="font-weight:600;font-size:13px;margin-bottom:6px;">Suggested (from project files):</div>';
  suggestions.forEach(function (s) {
    var div = document.createElement('div');
    div.className = 'dev-svc-suggestion';
    var text = document.createElement('span');
    text.textContent = '💡 ' + s.name;
    div.appendChild(text);
    var btn = document.createElement('button');
    btn.textContent = 'Add';
    btn.onclick = function () {
      openServiceForm({
        name: s.name,
        startCommand: s.startCommand || '',
        stopCommand: s.stopCommand || '',
        restartCommand: s.restartCommand || '',
        statusCommand: s.statusCommand || '',
        workingDirectory: ''
      }, null);
    };
    div.appendChild(btn);
    devSvcSuggestions.appendChild(div);
  });
}

function renderServicesCard() {
  if (!devSvcContent) return;
  if (devServices.length === 0) {
    devSvcContent.innerHTML = '<em style="color:#888;">No services defined. Click "+ Add Service" or use a suggestion.</em>';
    if (btnDevSvcCheckAll) btnDevSvcCheckAll.disabled = true;
    return;
  }
  if (btnDevSvcCheckAll) btnDevSvcCheckAll.disabled = false;

  devSvcContent.innerHTML = '';
  devServices.forEach(function (svc) {
    var div = document.createElement('div');
    div.className = 'dev-svc-item';

    var header = document.createElement('div');
    header.className = 'dev-svc-item-header';

    var nameEl = document.createElement('span');
    nameEl.className = 'dev-svc-item-name';
    nameEl.textContent = svc.name;
    header.appendChild(nameEl);

    var statusEl = document.createElement('span');
    var st = devServiceStatus[svc.id] || 'unknown';
    statusEl.className = 'dev-svc-item-status ' + st;
    statusEl.textContent = serviceStatusLabel(st);
    header.appendChild(statusEl);

    div.appendChild(header);

    var cmdEl = document.createElement('div');
    cmdEl.className = 'dev-svc-item-cmd';
    cmdEl.textContent = 'Start: ' + (svc.startCommand || '—');
    div.appendChild(cmdEl);

    var actions = document.createElement('div');
    actions.className = 'dev-svc-item-actions';

    var bStart = document.createElement('button');
    bStart.textContent = '▶ Start';
    bStart.disabled = !svc.startCommand;
    bStart.onclick = function () { doServiceAction(svc, 'start'); };
    actions.appendChild(bStart);

    var bStop = document.createElement('button');
    bStop.textContent = '■ Stop';
    bStop.className = 'danger';
    bStop.disabled = !svc.stopCommand;
    bStop.onclick = function () { doServiceAction(svc, 'stop'); };
    actions.appendChild(bStop);

    var bRestart = document.createElement('button');
    bRestart.textContent = '↻ Restart';
    bRestart.className = 'purple';
    bRestart.disabled = !svc.restartCommand;
    bRestart.onclick = function () { doServiceAction(svc, 'restart'); };
    actions.appendChild(bRestart);

    var bStatus = document.createElement('button');
    bStatus.textContent = '⟳ Status';
    bStatus.className = 'grey';
    bStatus.disabled = !svc.statusCommand;
    bStatus.onclick = function () { doServiceAction(svc, 'status'); };
    actions.appendChild(bStatus);

    var bEdit = document.createElement('button');
    bEdit.textContent = '✎ Edit';
    bEdit.className = 'grey';
    bEdit.onclick = function () { openServiceForm(svc, svc.id); };
    actions.appendChild(bEdit);

    var bDel = document.createElement('button');
    bDel.textContent = '🗑 Delete';
    bDel.className = 'danger';
    bDel.onclick = function () { deleteService(svc.id); };
    actions.appendChild(bDel);

    div.appendChild(actions);
    devSvcContent.appendChild(div);
  });
}

function serviceStatusLabel(st) {
  if (st === 'running') return '🟢 Running';
  if (st === 'stopped') return '🔴 Stopped';
  if (st === 'starting') return '🟡 Starting';
  return '⚠ Unknown';
}

function openServiceForm(svc, editId) {
  devEditingServiceId = editId;
  if (devSvcFormTitle) devSvcFormTitle.textContent = editId ? 'Edit Service' : 'Add Service';
  if (devSvcFName) devSvcFName.value = svc.name || '';
  if (devSvcFStart) devSvcFStart.value = svc.startCommand || '';
  if (devSvcFStop) devSvcFStop.value = svc.stopCommand || '';
  if (devSvcFRestart) devSvcFRestart.value = svc.restartCommand || '';
  if (devSvcFStatus) devSvcFStatus.value = svc.statusCommand || '';
  if (devSvcFCwd) devSvcFCwd.value = svc.workingDirectory || '';
  if (devSvcForm) devSvcForm.style.display = 'block';
}

function closeServiceForm() {
  devEditingServiceId = null;
  if (devSvcForm) devSvcForm.style.display = 'none';
}

on(btnDevSvcAdd, 'click', function () {
  openServiceForm({ name: '', startCommand: '', stopCommand: '', restartCommand: '', statusCommand: '', workingDirectory: '' }, null);
});

on(btnDevSvcCancel, 'click', closeServiceForm);

on(btnDevSvcSave, 'click', async function () {
  var name = devSvcFName ? devSvcFName.value.trim() : '';
  if (!name) { alert('Name is required.'); return; }

  var svc = {
    id: devEditingServiceId || undefined,
    name: name,
    startCommand: devSvcFStart ? devSvcFStart.value.trim() : '',
    stopCommand: devSvcFStop ? devSvcFStop.value.trim() : '',
    restartCommand: devSvcFRestart ? devSvcFRestart.value.trim() : '',
    statusCommand: devSvcFStatus ? devSvcFStatus.value.trim() : '',
    workingDirectory: devSvcFCwd ? devSvcFCwd.value.trim() : ''
  };

  if (devEditingServiceId) {
    for (var i = 0; i < devServices.length; i++) {
      if (devServices[i].id === devEditingServiceId) {
        svc.id = devEditingServiceId;
        devServices[i] = svc;
        break;
      }
    }
  } else {
    svc.id = 'svc-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
    devServices.push(svc);
  }

  await persistServices();
  closeServiceForm();
  renderServicesCard();
});

async function deleteService(id) {
  var svc = devServices.find(function (s) { return s.id === id; });
  if (!svc) return;
  if (!confirm('Delete service "' + svc.name + '"?')) return;
  devServices = devServices.filter(function (s) { return s.id !== id; });
  delete devServiceStatus[id];
  await persistServices();
  renderServicesCard();
}

async function persistServices() {
  try {
    await window.api.dev.saveServices({ projectPath: devLastProjectPath, services: devServices });
  } catch (e) {
    alert('Save failed: ' + e.message);
  }
}

async function doServiceAction(svc, action) {
  if (!devLastProjectPath) return;

  var fieldMap = { start: 'startCommand', stop: 'stopCommand', restart: 'restartCommand', status: 'statusCommand' };
  var cmdPreview = svc[fieldMap[action]];

  if (!cmdPreview) return;

  if (action !== 'status') {
    var msg = 'Run the following command?\n\n  ' + cmdPreview + '\n\nService: ' + svc.name + '\nWorking dir: ' + (svc.workingDirectory || devLastProjectPath) + '\n\nProceed?';
    if (!confirm(msg)) return;
    if (devSvcLogWrap) devSvcLogWrap.style.display = 'block';
    if (devSvcLog) devSvcLog.textContent = '$ ' + cmdPreview + '\n\n';
    devServiceStatus[svc.id] = 'starting';
    renderServicesCard();
  } else {
    if (devSvcLogWrap) devSvcLogWrap.style.display = 'block';
    if (devSvcLog) devSvcLog.textContent = '$ ' + cmdPreview + '\n\n';
  }

  try {
    var res = await window.api.dev.serviceAction({
      projectPath: devLastProjectPath,
      service: svc,
      action: action
    });
    if (devSvcLog) {
      devSvcLog.textContent += (res.output || '') + '\n';
      devSvcLog.scrollTop = devSvcLog.scrollHeight;
    }
    if (action === 'status') {
      devServiceStatus[svc.id] = res.state || 'unknown';
    } else {
      if (svc.statusCommand) {
        try {
          var sres = await window.api.dev.serviceAction({
            projectPath: devLastProjectPath,
            service: svc,
            action: 'status'
          });
          devServiceStatus[svc.id] = (sres && sres.state) || 'unknown';
        } catch (e) {
          devServiceStatus[svc.id] = 'unknown';
        }
      } else {
        devServiceStatus[svc.id] = res.success ? 'running' : 'unknown';
      }
    }
  } catch (err) {
    if (devSvcLog) devSvcLog.textContent += '[Exception] ' + err.message + '\n';
    devServiceStatus[svc.id] = 'unknown';
  }
  renderServicesCard();
}

on(btnDevSvcCheckAll, 'click', async function () {
  if (!devLastProjectPath || devServices.length === 0) return;
  if (devSvcLogWrap) devSvcLogWrap.style.display = 'block';
  if (devSvcLog) devSvcLog.textContent = '';
  for (var i = 0; i < devServices.length; i++) {
    var svc = devServices[i];
    if (!svc.statusCommand) {
      devServiceStatus[svc.id] = 'unknown';
      continue;
    }
    try {
      var res = await window.api.dev.serviceAction({
        projectPath: devLastProjectPath,
        service: svc,
        action: 'status'
      });
      devServiceStatus[svc.id] = (res && res.state) || 'unknown';
      if (devSvcLog) {
        devSvcLog.textContent += '[' + svc.name + '] ' + (res.state || 'unknown') + '  (exit ' + res.code + ')\n';
        devSvcLog.scrollTop = devSvcLog.scrollHeight;
      }
    } catch (e) {
      devServiceStatus[svc.id] = 'unknown';
    }
    renderServicesCard();
  }
});

on(btnDevSvcCheckAll, 'click', async function () {
  // ... existing Phase 4 handler (unchanged)
});

// ============ DEVELOPER MODE: VERIFY (Phase 5) ============
async function loadDevVerify(pathStr) {
  if (!devVerifyContent) return;
  devVerifyContent.innerHTML = '<em style="color:#888;">Detecting checks...</em>';
  devVerifyResults = {};
  devVerifyActive = {};
  try {
    var res = await window.api.dev.detectVerify(pathStr);
    devVerifyChecks = (res && res.checks) || [];
    var saved = (res && res.savedResults) || {};
    // Hydrate results from saved
    Object.keys(saved).forEach(function (id) {
      if (saved[id] && saved[id].status) {
        devVerifyResults[id] = saved[id].status;
      }
    });
    renderVerifyCard();
  } catch (err) {
    devVerifyContent.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
    if (btnDevVerifyAll) btnDevVerifyAll.disabled = true;
  }
}

function verifyStatusIcon(st) {
  if (st === 'pass') return '✅';
  if (st === 'fail') return '❌';
  if (st === 'running') return '🟡';
  return '⚪';
}

function renderVerifyCard() {
  if (!devVerifyContent) return;

  if (devVerifyChecks.length === 0) {
    devVerifyContent.innerHTML = '<em style="color:#888;">No verification checks detected. Add scripts like "typecheck", "lint", "build", or "test" to package.json.</em>';
    if (btnDevVerifyAll) btnDevVerifyAll.disabled = true;
    return;
  }

  if (btnDevVerifyAll) btnDevVerifyAll.disabled = false;

  devVerifyContent.innerHTML = '';
  devVerifyChecks.forEach(function (check) {
    var st = devVerifyResults[check.id];
    var div = document.createElement('div');
    div.className = 'dev-verify-item' + (st ? ' status-' + st : '');
    div.setAttribute('data-check-id', check.id);

    var icon = document.createElement('span');
    icon.className = 'dev-verify-icon';
    icon.textContent = verifyStatusIcon(st);
    div.appendChild(icon);

    var name = document.createElement('span');
    name.className = 'dev-verify-name';
    name.textContent = check.label;
    div.appendChild(name);

    var cmd = document.createElement('span');
    cmd.className = 'dev-verify-cmd';
    cmd.textContent = check.command;
    div.appendChild(cmd);

    var runBtn = document.createElement('button');
    runBtn.textContent = '▶ Run';
    runBtn.disabled = (st === 'running');
    runBtn.onclick = function () { runOneVerify(check); };
    div.appendChild(runBtn);

    devVerifyContent.appendChild(div);
  });
}

async function runOneVerify(check) {
  if (!devLastProjectPath) return;
  if (devVerifyActive[check.id]) return;

  if (devVerifyLogWrap) devVerifyLogWrap.style.display = 'block';
  if (devVerifyLog) {
    devVerifyLog.textContent += '\n$ ' + check.command + '   [' + check.label + ']\n';
    devVerifyLog.scrollTop = devVerifyLog.scrollHeight;
  }

  devVerifyResults[check.id] = 'running';
  renderVerifyCard();
  if (btnDevVerifyStop) btnDevVerifyStop.disabled = false;

  try {
    var res = await window.api.dev.runVerify({
      projectPath: devLastProjectPath,
      check: check
    });
    if (res && res.verifyId) {
      devVerifyActive[check.id] = res.verifyId;
    } else {
      devVerifyResults[check.id] = 'fail';
      renderVerifyCard();
    }
  } catch (err) {
    if (devVerifyLog) devVerifyLog.textContent += '[Exception] ' + err.message + '\n';
    devVerifyResults[check.id] = 'fail';
    renderVerifyCard();
  }
}

function runAllVerify() {
  if (devVerifyChecks.length === 0) return;
  devVerifyQueue = devVerifyChecks.slice();
  devVerifyRunAllMode = true;
  if (btnDevVerifyStop) btnDevVerifyStop.disabled = false;
  processVerifyQueue();
}

async function processVerifyQueue() {
  if (devVerifyQueue.length === 0) {
    devVerifyRunAllMode = false;
    if (btnDevVerifyStop) btnDevVerifyStop.disabled = true;
    return;
  }
  var check = devVerifyQueue.shift();
  await runOneVerify(check);
  // Wait for this check to finish — handled by exit event; queue resumes there
}

on(btnDevVerifyAll, 'click', function () {
  runAllVerify();
});

on(btnDevVerifyStop, 'click', async function () {
  var ids = Object.keys(devVerifyActive);
  if (ids.length === 0) return;
  if (!confirm('Stop the running verification?')) return;
  devVerifyRunAllMode = false;
  devVerifyQueue = [];
  for (var i = 0; i < ids.length; i++) {
    try {
      await window.api.dev.stopVerify(devVerifyActive[ids[i]]);
    } catch (e) {}
  }
});

on(btnDevVerifyClear, 'click', async function () {
  if (!devLastProjectPath) return;
  if (!confirm('Clear saved verify results?')) return;
  try {
    await window.api.dev.clearVerify(devLastProjectPath);
    devVerifyResults = {};
    renderVerifyCard();
    if (devVerifyLog) devVerifyLog.textContent = '';
  } catch (err) {
    alert('Clear failed: ' + err.message);
  }
});

// ---------- Streaming listener ----------
if (window.api && window.api.dev && window.api.dev.onVerifyOutput) {
  window.api.dev.onVerifyOutput(function (payload) {
    if (!payload) return;

    if (payload.type === 'exit') {
      var newStatus = payload.status || (payload.code === 0 ? 'pass' : 'fail');
      devVerifyResults[payload.checkId] = newStatus;
      delete devVerifyActive[payload.checkId];

      if (devVerifyLog) {
        devVerifyLog.textContent += '[Process exited with code ' + payload.code + ']\n';
        devVerifyLog.scrollTop = devVerifyLog.scrollHeight;
      }

      renderVerifyCard();

            if (devVerifyRunAllMode) {
        setTimeout(function () { processVerifyQueue(); }, 300);
      } else if (Object.keys(devVerifyActive).length === 0) {
        if (btnDevVerifyStop) btnDevVerifyStop.disabled = true;
      }

      // Phase 6: refresh Debug Center when a verify check finishes
      if (devLastProjectPath) loadDevDebug(devLastProjectPath);
    } else {
      if (devVerifyLog) {
        devVerifyLog.textContent += payload.data || '';
        devVerifyLog.scrollTop = devVerifyLog.scrollHeight;
      }
    }
  });
}



// ============ DEVELOPER MODE: DEBUG CENTER (Phase 6) ============
async function loadDevDebug(pathStr) {
  if (!devDebugList) return;
  try {
    var res = await window.api.dev.loadIssues(pathStr);
    devIssues = (res && res.issues) || [];
    renderDebugCard();
  } catch (err) {
    devDebugList.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
  }
}

function issueStatusLabel(st) {
  if (st === 'open') return 'OPEN';
  if (st === 'in_progress') return 'IN PROGRESS';
  if (st === 'fix_applied') return 'FIX APPLIED';
  if (st === 'verified') return 'VERIFIED';
  if (st === 'closed') return 'CLOSED';
  return st;
}

function renderDebugCard() {
  if (!devDebugList || !devDebugSummary) return;

  var openCount = devIssues.filter(function (i) { return i.status === 'open' || i.status === 'in_progress'; }).length;
  var techCount = devIssues.filter(function (i) { return i.type === 'technical'; }).length;
  var behCount = devIssues.filter(function (i) { return i.type === 'behavioral'; }).length;
  var resolvedCount = devIssues.filter(function (i) { return i.status === 'closed' || i.status === 'verified'; }).length;

  devDebugSummary.innerHTML = '';
  var sumData = [
    { label: 'Total', num: devIssues.length, icon: '📋' },
    { label: 'Technical', num: techCount, icon: '🔴' },
    { label: 'Behavioral', num: behCount, icon: '🟠' },
    { label: 'Open', num: openCount, icon: '⚡' },
    { label: 'Resolved', num: resolvedCount, icon: '✅' }
  ];
  sumData.forEach(function (d) {
    var div = document.createElement('div');
    div.className = 'sum-item';
    div.innerHTML = '<span>' + d.icon + '</span><span class="num">' + d.num + '</span><span style="font-weight:normal;color:#666;">' + d.label + '</span>';
    devDebugSummary.appendChild(div);
  });

  // Update filter button states
  var filterBtns = document.querySelectorAll('.dev-debug-filter');
  filterBtns.forEach(function (b) {
    if (b.getAttribute('data-filter') === devDebugFilter) b.classList.add('active');
    else b.classList.remove('active');
  });

  // Filter
  var filtered = devIssues.filter(function (i) {
    if (devDebugFilter === 'all') return true;
    if (devDebugFilter === 'technical') return i.type === 'technical';
    if (devDebugFilter === 'behavioral') return i.type === 'behavioral';
    if (devDebugFilter === 'open') return i.status === 'open' || i.status === 'in_progress';
    if (devDebugFilter === 'resolved') return i.status === 'closed' || i.status === 'verified';
    return true;
  });

  if (filtered.length === 0) {
    devDebugList.innerHTML = '<div class="dev-debug-empty">No issues in this view.</div>';
    return;
  }

  devDebugList.innerHTML = '';
  filtered.forEach(function (issue) {
    devDebugList.appendChild(buildIssueElement(issue));
  });
}

function buildIssueElement(issue) {
  var expanded = !!devDebugExpanded[issue.id];
  var div = document.createElement('div');
  div.className = 'dev-issue type-' + issue.type + ' status-' + issue.status;

  var header = document.createElement('div');
  header.className = 'dev-issue-header';

  var tag = document.createElement('span');
  tag.className = 'dev-issue-type-tag';
  tag.textContent = issue.type === 'technical' ? 'TECH' : 'BEHAV';
  header.appendChild(tag);

  var title = document.createElement('span');
  title.className = 'dev-issue-title';
  title.textContent = issue.title + (issue.occurrences > 1 ? '  (x' + issue.occurrences + ')' : '');
  header.appendChild(title);

  var badge = document.createElement('span');
  badge.className = 'dev-issue-status-badge status-' + issue.status;
  badge.textContent = issueStatusLabel(issue.status);
  header.appendChild(badge);

  header.addEventListener('click', function () {
    devDebugExpanded[issue.id] = !devDebugExpanded[issue.id];
    renderDebugCard();
  });
  div.appendChild(header);

  if (expanded) {
    var body = document.createElement('div');
    body.className = 'dev-issue-body';

    if (issue.file) {
      body.innerHTML += '<div class="dev-issue-row"><span class="lbl">File:</span> ' + escapeHtml(issue.file) + (issue.line ? ':' + issue.line : '') + '</div>';
    }
    if (issue.checkId) {
      body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Check:</span> ' + escapeHtml(issue.checkId) + '</div>';
    }
    if (issue.command) {
      body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Command:</span> <code>' + escapeHtml(issue.command) + '</code></div>';
    }

    if (issue.type === 'technical' && issue.output) {
      body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Output:</span></div><pre class="dev-issue-output">' + escapeHtml(issue.output) + '</pre>';
      if (issue.code !== undefined && issue.code !== null) {
        body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Exit code:</span> ' + issue.code + '</div>';
      }
    }

    if (issue.type === 'behavioral') {
      if (issue.expected) body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Expected:</span> ' + escapeHtml(issue.expected) + '</div>';
      if (issue.actual)   body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Actual:</span> ' + escapeHtml(issue.actual) + '</div>';
      if (issue.steps)    body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Steps:</span><br>' + escapeHtml(issue.steps).replace(/\n/g, '<br>') + '</div>';
      if (issue.notes)    body.innerHTML += '<div class="dev-issue-row"><span class="lbl">Notes:</span> ' + escapeHtml(issue.notes) + '</div>';
    }

    var actions = document.createElement('div');
    actions.className = 'dev-issue-actions';

    var statuses = ['open', 'in_progress', 'fix_applied', 'verified', 'closed'];
    statuses.forEach(function (st) {
      var btn = document.createElement('button');
      btn.className = 'status-btn' + (issue.status === st ? ' current' : '');
      btn.textContent = issueStatusLabel(st);
      btn.onclick = function (e) {
        e.stopPropagation();
        changeIssueStatus(issue.id, st);
      };
      actions.appendChild(btn);
    });

    var rightActions = document.createElement('div');
    rightActions.className = 'right-actions';

    var aiBtn = document.createElement('button');
    aiBtn.className = 'purple';
    aiBtn.textContent = '📋 Copy AI Report';
    aiBtn.onclick = function (e) {
      e.stopPropagation();
      copyAiReport(issue.id);
    };
    rightActions.appendChild(aiBtn);

    var delBtn = document.createElement('button');
    delBtn.className = 'danger';
    delBtn.textContent = '🗑 Delete';
    delBtn.onclick = function (e) {
      e.stopPropagation();
      deleteIssueConfirm(issue.id);
    };
    rightActions.appendChild(delBtn);

    actions.appendChild(rightActions);
    body.appendChild(actions);
    div.appendChild(body);
  }

  return div;
}

async function changeIssueStatus(issueId, newStatus) {
  if (!devLastProjectPath) return;
  try {
    var res = await window.api.dev.updateIssueStatus({
      projectPath: devLastProjectPath,
      issueId: issueId,
      status: newStatus
    });
    if (res && res.success) {
      await loadDevDebug(devLastProjectPath);
    } else {
      alert('Update failed: ' + (res && res.error || 'unknown'));
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

async function deleteIssueConfirm(issueId) {
  if (!confirm('Delete this issue?')) return;
  try {
    await window.api.dev.deleteIssue({ projectPath: devLastProjectPath, issueId: issueId });
    await loadDevDebug(devLastProjectPath);
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

async function copyAiReport(issueId) {
  if (!devLastProjectPath) return;
  try {
    var res = await window.api.dev.getIssueAiReport({ projectPath: devLastProjectPath, issueId: issueId });
    if (res && res.success && res.report) {
      try {
        await navigator.clipboard.writeText(res.report);
        alert('AI report copied to clipboard.');
      } catch (e) {
        // Fallback: show in a textarea prompt
        prompt('Copy this AI report:', res.report);
      }
    } else {
      alert('Could not build report: ' + (res && res.error || 'unknown'));
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

// ---- Filter buttons ----
document.querySelectorAll('.dev-debug-filter').forEach(function (btn) {
  btn.addEventListener('click', function () {
    devDebugFilter = btn.getAttribute('data-filter');
    renderDebugCard();
  });
});

// ---- Add issue: open form ----
function openDebugForm(mode) {
  devDebugFormMode = mode;
  if (devDebugFormTitle) devDebugFormTitle.textContent = mode === 'behavioral' ? 'Add Behavioral Issue' : 'Add Technical Issue';
  // Reset fields
  [devDebugFTitle, devDebugFFile, devDebugFLine, devDebugFExpected, devDebugFActual, devDebugFSteps, devDebugFNotes, devDebugFCommand, devDebugFOutput].forEach(function (el) {
    if (el) el.value = '';
  });
  // Toggle visibility
  var behBlock = devDebugForm.querySelector('.dev-debug-only-behavioral');
  var techBlock = devDebugForm.querySelector('.dev-debug-only-technical');
  if (behBlock) behBlock.classList.toggle('hidden', mode !== 'behavioral');
  if (techBlock) techBlock.classList.toggle('hidden', mode !== 'technical');
  if (devDebugForm) devDebugForm.style.display = 'block';
}

function closeDebugForm() {
  devDebugFormMode = null;
  if (devDebugForm) devDebugForm.style.display = 'none';
}

on(btnDevDebugAddBehavioral, 'click', function () { openDebugForm('behavioral'); });
on(btnDevDebugAddTechnical, 'click', function () { openDebugForm('technical'); });
on(btnDevDebugCancel, 'click', closeDebugForm);

on(btnDevDebugSave, 'click', async function () {
  if (!devDebugFormMode) return;
  var title = devDebugFTitle ? devDebugFTitle.value.trim() : '';
  if (!title) { alert('Title is required.'); return; }

  var base = {
    title: title,
    file: devDebugFFile ? devDebugFFile.value.trim() : '',
    line: devDebugFLine && devDebugFLine.value ? parseInt(devDebugFLine.value, 10) : null
  };

  try {
    var res;
    if (devDebugFormMode === 'behavioral') {
      res = await window.api.dev.addBehavioralIssue({
        projectPath: devLastProjectPath,
        issue: Object.assign({}, base, {
          expected: devDebugFExpected ? devDebugFExpected.value : '',
          actual: devDebugFActual ? devDebugFActual.value : '',
          steps: devDebugFSteps ? devDebugFSteps.value : '',
          notes: devDebugFNotes ? devDebugFNotes.value : ''
        })
      });
    } else {
      res = await window.api.dev.addTechnicalIssue({
        projectPath: devLastProjectPath,
        issue: Object.assign({}, base, {
          command: devDebugFCommand ? devDebugFCommand.value : '',
          output: devDebugFOutput ? devDebugFOutput.value : ''
        })
      });
    }
    if (res && res.success) {
      closeDebugForm();
      await loadDevDebug(devLastProjectPath);
    } else {
      alert('Save failed: ' + (res && res.error || 'unknown'));
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
});

on(btnDevDebugClearClosed, 'click', async function () {
  if (!devLastProjectPath) return;
  if (!confirm('Remove all CLOSED issues? (Verified issues will remain.)')) return;
  try {
    await window.api.dev.clearIssues({ projectPath: devLastProjectPath, filter: 'closed' });
    await loadDevDebug(devLastProjectPath);
  } catch (err) {
    alert('Error: ' + err.message);
  }
});

// ============ DEVELOPER MODE: SNAPSHOTS (Phase 7) ============
function formatBytes(bytes) {
  if (!bytes || bytes < 1024) return (bytes || 0) + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function formatDate(iso) {
  try {
    var d = new Date(iso);
    var opts = { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' };
    return d.toLocaleString(undefined, opts);
  } catch (e) { return iso; }
}

function snapTypeIcon(type) {
  if (type === 'safety') return '🛡️';
  if (type === 'auto') return '⚙️';
  return '📸';
}

async function loadDevSnapshots(pathStr) {
  if (!devSnapList) return;
  devSnapList.innerHTML = '<em style="color:#888;">Loading...</em>';
  try {
    var res = await window.api.dev.listDevSnapshots(pathStr);
    devSnapshots = (res && res.snapshots) || [];
    renderSnapshotsCard();
  } catch (err) {
    devSnapList.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
  }
}

function renderSnapshotsCard() {
  if (!devSnapList) return;

  if (devSnapshots.length === 0) {
    devSnapList.innerHTML = '<div class="dev-snap-empty">No snapshots yet. Click "📸 Create Snapshot" to save the current state.</div>';
    return;
  }

  devSnapList.innerHTML = '';
  devSnapshots.forEach(function (s) {
    var div = document.createElement('div');
    div.className = 'dev-snap-item type-' + (s.type || 'manual');

    var icon = document.createElement('span');
    icon.className = 'dev-snap-icon';
    icon.textContent = snapTypeIcon(s.type);
    div.appendChild(icon);

    var info = document.createElement('div');
    info.className = 'dev-snap-info';

    var name = document.createElement('div');
    name.className = 'dev-snap-name';
    var title = s.note || ('Snapshot ' + s.id.replace('snap-', '').slice(0, 6));
    if (s.type === 'safety') title = '🛡️ ' + title;
    else if (s.type === 'auto') title = '⚙️ ' + title;
    name.textContent = title;
    info.appendChild(name);

    var meta = document.createElement('div');
    meta.className = 'dev-snap-meta';
    meta.textContent = formatDate(s.createdAt) + '  ·  ' + formatBytes(s.sizeBytes);
    if (s.reason) meta.textContent += '  ·  ' + s.reason;
    info.appendChild(meta);

    div.appendChild(info);

    var actions = document.createElement('div');
    actions.className = 'dev-snap-actions-inline';

    var restoreBtn = document.createElement('button');
    restoreBtn.textContent = '↺ Restore';
    restoreBtn.className = 'purple';
    restoreBtn.onclick = function () { restoreSnapshotConfirm(s); };
    actions.appendChild(restoreBtn);

    var delBtn = document.createElement('button');
    delBtn.textContent = '🗑';
    delBtn.className = 'danger';
    delBtn.onclick = function () { deleteSnapshotConfirm(s); };
    actions.appendChild(delBtn);

    div.appendChild(actions);
    devSnapList.appendChild(div);
  });
}

on(btnDevSnapCreate, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  var note = await inputDialog('Snapshot note (optional):', '');
  if (note === null) return; // cancelled
  try {
    var res = await window.api.dev.createDevSnapshot({
      projectPath: devLastProjectPath,
      type: 'manual',
      note: (note || '').trim()
    });
    if (res && res.success) {
      await loadDevSnapshots(devLastProjectPath);
    } else {
      alert('Create failed: ' + (res && res.error || 'unknown'));
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
});

on(btnDevSnapRefresh, 'click', function () {
  if (devLastProjectPath) loadDevSnapshots(devLastProjectPath);
});

async function restoreSnapshotConfirm(snap) {
  if (!devLastProjectPath) return;
  var label = snap.note || snap.id;
  var msg = '⚠ RESTORE SNAPSHOT?\n\n' +
    '"' + label + '"\n' +
    formatDate(snap.createdAt) + '\n\n' +
    'Current files (except node_modules, .git, .devmode, .snapshots) will be REPLACED by the snapshot contents.\n\n' +
    'A safety snapshot of the current state will be created first.\n\n' +
    'Proceed?';
  if (!confirm(msg)) return;

  try {
    var res = await window.api.dev.restoreDevSnapshot({
      projectPath: devLastProjectPath,
      snapshotId: snap.id
    });
    if (res && res.success) {
      alert('✅ Restored.\n\nSafety snapshot saved: ' + res.safetySnapshotId);
      await loadDevSnapshots(devLastProjectPath);
      // Refresh other panels since files changed
      await loadDevVerify(devLastProjectPath);
      await loadDevDebug(devLastProjectPath);
      await loadDevServices(devLastProjectPath);
      await loadDevRunDetect(devLastProjectPath);
    } else {
      alert('❌ Restore failed: ' + (res && res.error || 'unknown'));
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

async function deleteSnapshotConfirm(snap) {
  if (!devLastProjectPath) return;
  var label = snap.note || snap.id;
  if (!confirm('Delete snapshot "' + label + '"?\n\nThis cannot be undone.')) return;
  try {
    var res = await window.api.dev.deleteDevSnapshot({
      projectPath: devLastProjectPath,
      snapshotId: snap.id
    });
    if (res && res.success) {
      await loadDevSnapshots(devLastProjectPath);
    } else {
      alert('Delete failed: ' + (res && res.error || 'unknown'));
    }
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

// ============ DEVELOPER MODE: APP IDENTITY (Phase 8) ============
function setIdentityStatus(msg, color) {
  if (!devIdStatus) return;
  devIdStatus.textContent = msg || '';
  devIdStatus.style.color = color || '#2e7d32';
}

function renderLogoPreview(logoPath) {
  if (!devIdLogoPreview) return;
  if (!logoPath) {
    devIdLogoPreview.innerHTML = '<span style="color:#888; font-size:12px;">No logo</span>';
    return;
  }
  // Use file:// URL for local image preview
  var url = 'file://' + logoPath.replace(/\\/g, '/');
  devIdLogoPreview.innerHTML = '<img src="' + url + '" alt="Logo preview">';
}

async function loadDevIdentity(pathStr) {
  if (!devIdName) return;
  setIdentityStatus('');
  try {
    var res = await window.api.dev.loadIdentity(pathStr);
    var saved = res && res.saved;
    var suggested = res && res.suggested || {};

    if (saved) {
      devIdentity = Object.assign({}, devIdentity, saved);
      if (devIdName) devIdName.value = saved.appName || '';
      if (devIdAppId) devIdAppId.value = saved.appId || '';
      if (devIdVersion) devIdVersion.value = saved.version || '1.0.0';
      if (devIdPublisher) devIdPublisher.value = saved.publisher || '';
      renderLogoPreview(saved.logoPath || '');
    } else {
      // Prefill with suggestions
      if (devIdName) devIdName.value = suggested.appName || '';
      if (devIdAppId) devIdAppId.value = suggested.appId || '';
      if (devIdVersion) devIdVersion.value = suggested.version || '1.0.0';
      if (devIdPublisher) devIdPublisher.value = suggested.publisher || '';
      renderLogoPreview(suggested.logoPath || '');
      devIdentity.logoPath = suggested.logoPath || '';
    }
  } catch (err) {
    setIdentityStatus('Load failed: ' + err.message, '#c0392b');
  }
}

on(btnDevIdChooseLogo, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  var res = await window.api.dev.chooseLogo();
  if (!res || res.canceled) return;
  if (res.error) { alert('Choose failed: ' + res.error); return; }

  var prep = await window.api.dev.prepareLogo({
    projectPath: devLastProjectPath,
    sourcePath: res.sourcePath
  });
  if (!prep || !prep.success) {
    alert('Logo preparation failed: ' + (prep && prep.error || 'unknown'));
    return;
  }
  devIdentity.logoPath = prep.target;
  devIdentity.logoOriginalPath = res.sourcePath;
  renderLogoPreview(prep.target);
  if (prep.warning) setIdentityStatus(prep.warning, '#b8860b');
  else setIdentityStatus('Logo ready. Click Save Identity to persist.', '#b8860b');
});

on(btnDevIdClearLogo, 'click', function () {
  devIdentity.logoPath = '';
  devIdentity.logoOriginalPath = '';
  renderLogoPreview('');
});

on(btnDevIdSave, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  setIdentityStatus('');

  var payload = {
    appName: devIdName ? devIdName.value.trim() : '',
    appId: devIdAppId ? devIdAppId.value.trim() : '',
    version: devIdVersion ? devIdVersion.value.trim() : '',
    publisher: devIdPublisher ? devIdPublisher.value.trim() : '',
    logoPath: devIdentity.logoPath || '',
    logoOriginalPath: devIdentity.logoOriginalPath || ''
  };

  try {
    var res = await window.api.dev.saveIdentity({
      projectPath: devLastProjectPath,
      identity: payload
    });
    if (res && res.success) {
      setIdentityStatus('✅ Identity saved.', '#2e7d32');
    } else {
      setIdentityStatus('❌ ' + (res && res.error || 'unknown error'), '#c0392b');
    }
  } catch (err) {
    setIdentityStatus('❌ ' + err.message, '#c0392b');
  }
});

// ============ DEVELOPER MODE: BUILD & RELEASE (Phase 9) ============
function setBuildStatus(state, label) {
  if (!devBuildStatus) return;
  devBuildStatus.className = 'dev-run-status ' + state;
  devBuildStatus.textContent = label;
}

async function loadDevBuild(pathStr) {
  if (!devBuildPrecheck) return;
  devBuildPrecheck.innerHTML = '<em style="color:#888;">Loading readiness...</em>';
  devBuildArtifactsList = [];

  try {
    var res = await window.api.dev.detectBuild(pathStr);
    devBuildInfo = res || { applicable: false, commands: [] };
    renderBuildPrecheck();
    renderBuildControls();

    var artRes = await window.api.dev.scanArtifacts(pathStr);
    devBuildArtifactsList = (artRes && artRes.artifacts) || [];
    renderArtifacts();
  } catch (err) {
    devBuildPrecheck.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
  }
}

function readinessChecks() {
  var checks = [];

  checks.push({
    ok: !!devLastProjectPath,
    label: 'Project selected',
    detail: devLastProjectPath || 'No project',
    warn: false
  });

  var buildOk = !!(devBuildInfo && devBuildInfo.applicable && devBuildInfo.commands && devBuildInfo.commands.length > 0);
  checks.push({
    ok: buildOk,
    label: 'Build command',
    detail: buildOk ? (devBuildInfo.commands[0].command + ' detected') : 'No build script found',
    warn: !buildOk
  });

  var depsOk = !!(devCurrentDeps && devCurrentDeps.applicable && devCurrentDeps.missing && devCurrentDeps.missing.length === 0);
  checks.push({
    ok: depsOk,
    label: 'Dependencies',
    detail: depsOk ? 'All installed' : ((devCurrentDeps && devCurrentDeps.applicable) ? (devCurrentDeps.missing.length + ' missing') : 'Not applicable'),
    warn: !depsOk
  });

  checks.push({
    ok: !!(devIdentity.appName),
    label: 'App Name',
    detail: devIdentity.appName || 'Not set',
    warn: !devIdentity.appName
  });

  checks.push({
    ok: !!(devIdentity.appId),
    label: 'App ID',
    detail: devIdentity.appId || 'Not set',
    warn: !devIdentity.appId
  });

  checks.push({
    ok: !!(devIdentity.version),
    label: 'Version',
    detail: devIdentity.version || 'Not set',
    warn: !devIdentity.version
  });

  checks.push({
    ok: !!(devIdentity.logoPath),
    label: 'Logo',
    detail: devIdentity.logoPath ? 'Configured' : 'Not set (optional but recommended)',
    warn: !devIdentity.logoPath
  });

  // Verify: all detected checks should have a status
  var verifyHasRuns = false;
  var verifyAnyFail = false;
  if (devVerifyChecks && devVerifyChecks.length > 0) {
    devVerifyChecks.forEach(function (c) {
      if (devVerifyResults[c.id]) {
        verifyHasRuns = true;
        if (devVerifyResults[c.id] === 'fail') verifyAnyFail = true;
      }
    });
  }
  checks.push({
    ok: verifyHasRuns && !verifyAnyFail,
    label: 'Verification',
    detail: !verifyHasRuns ? 'No checks run yet' : (verifyAnyFail ? 'Some checks failed' : 'All passed'),
    warn: !verifyHasRuns || verifyAnyFail
  });

  return checks;
}

function renderBuildPrecheck() {
  if (!devBuildPrecheck) return;
  var checks = readinessChecks();
  var html = '<div class="dev-precheck-header">RELEASE READINESS</div>';
  checks.forEach(function (c) {
    var cls = 'dev-precheck-row' + (c.ok ? '' : (c.warn ? ' pc-warn' : ' pc-fail'));
    var icon = c.ok ? '✅' : (c.warn ? '⚠' : '❌');
    html += '<div class="' + cls + '"><span class="pc-icon">' + icon + '</span><span class="pc-label">' + escapeHtml(c.label) + '</span><span class="pc-detail">' + escapeHtml(c.detail) + '</span></div>';
  });
  devBuildPrecheck.innerHTML = html;
}

function renderBuildControls() {
  if (!devBuildControls || !devBuildInfo) return;
  if (!devBuildInfo.applicable || devBuildInfo.commands.length === 0) {
    devBuildControls.style.display = 'none';
    if (devBuildInfo.reason) {
      devBuildPrecheck.innerHTML += '<div style="margin-top:8px;color:#888;font-size:12px;">' + escapeHtml(devBuildInfo.reason) + '</div>';
    }
    return;
  }
  devBuildControls.style.display = 'block';

  if (devBuildSelect) {
    devBuildSelect.innerHTML = '';
    devBuildInfo.commands.forEach(function (c) {
      var opt = document.createElement('option');
      opt.value = c.command;
      opt.textContent = c.command + (c.recommended ? '  ⭐' : '') + '   — ' + c.script;
      devBuildSelect.appendChild(opt);
    });
    // Prefer first recommended
    var toSelect = 0;
    for (var i = 0; i < devBuildInfo.commands.length; i++) {
      if (devBuildInfo.commands[i].recommended) { toSelect = i; break; }
    }
    devBuildSelect.selectedIndex = toSelect;
  }
  if (btnDevBuildRun) btnDevBuildRun.disabled = false;
  if (btnDevBuildStop) btnDevBuildStop.disabled = true;
  setBuildStatus('stopped', '⚪ Idle');
}

function renderArtifacts() {
  if (!devBuildArtifacts) return;
  if (!devBuildArtifactsList || devBuildArtifactsList.length === 0) {
    devBuildArtifacts.innerHTML = '<em style="color:#888;">No artifacts found yet. Run a build to generate them.</em>';
    return;
  }

  devBuildArtifacts.innerHTML = '';

  var success = document.createElement('div');
  success.className = 'dev-build-success';
  success.textContent = '✓ ' + devBuildArtifactsList.length + ' artifact(s) found.';
  devBuildArtifacts.appendChild(success);

  devBuildArtifactsList.forEach(function (a) {
    var div = document.createElement('div');
    div.className = 'dev-artifact-item';

    var icon = document.createElement('span');
    icon.className = 'dev-artifact-icon';
    var ext = (a.ext || '').toLowerCase();
    if (ext === '.exe' || ext === '.msi') icon.textContent = '📦';
    else if (ext === '.zip') icon.textContent = '🗜️';
    else icon.textContent = '📄';
    div.appendChild(icon);

    var info = document.createElement('div');
    info.className = 'dev-artifact-info';

    var name = document.createElement('div');
    name.className = 'dev-artifact-name';
    name.textContent = a.name;
    name.title = a.path;
    info.appendChild(name);

    var meta = document.createElement('div');
    meta.className = 'dev-artifact-meta';
    meta.textContent = formatBytes(a.sizeBytes) + (a.modifiedAt ? '  ·  ' + formatDate(a.modifiedAt) : '');
    info.appendChild(meta);

    div.appendChild(info);

    var actions = document.createElement('div');
    actions.className = 'dev-artifact-actions';

    var openBtn = document.createElement('button');
    openBtn.textContent = '📂 Open Location';
    openBtn.className = 'grey';
    openBtn.onclick = function () { window.api.dev.openArtifact(a.path); };
    actions.appendChild(openBtn);

    div.appendChild(actions);
    devBuildArtifacts.appendChild(div);
  });
}

on(btnDevBuildRun, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  if (!devBuildSelect || !devBuildSelect.value) { alert('No build command selected.'); return; }

  var cmd = devBuildSelect.value;

  var warnList = [];
  readinessChecks().forEach(function (c) {
    if (!c.ok && c.warn) warnList.push('⚠ ' + c.label + ': ' + c.detail);
  });

  var msg = 'Build the application?\n\n' +
    '  ' + cmd + '\n\n' +
    'Working directory:\n  ' + devLastProjectPath + '\n\n';
  if (warnList.length > 0) {
    msg += 'WARNINGS:\n' + warnList.join('\n') + '\n\n';
  }
  msg += 'The build process may take several minutes and produce a large output. Proceed?';

  if (!confirm(msg)) return;

  if (devBuildLogWrap) devBuildLogWrap.style.display = 'block';
  if (devBuildLog) devBuildLog.textContent = '$ ' + cmd + '\n\n';
  setBuildStatus('starting', '🟡 Starting...');
  if (btnDevBuildRun) btnDevBuildRun.disabled = true;
  if (btnDevBuildStop) btnDevBuildStop.disabled = false;

  try {
    var res = await window.api.dev.runBuild({
      projectPath: devLastProjectPath,
      buildCommand: cmd
    });
    if (res && res.buildId) {
      devBuildId = res.buildId;
      setBuildStatus('running', '🟢 Building...');
    } else {
      if (devBuildLog) devBuildLog.textContent += '[Failed to start] ' + ((res && res.error) || 'unknown') + '\n';
      setBuildStatus('failed', '🔴 Failed');
      if (btnDevBuildRun) btnDevBuildRun.disabled = false;
      if (btnDevBuildStop) btnDevBuildStop.disabled = true;
    }
  } catch (err) {
    if (devBuildLog) devBuildLog.textContent += '[Exception] ' + err.message + '\n';
    setBuildStatus('failed', '🔴 Failed');
    if (btnDevBuildRun) btnDevBuildRun.disabled = false;
    if (btnDevBuildStop) btnDevBuildStop.disabled = true;
  }
});

on(btnDevBuildStop, 'click', async function () {
  if (!devBuildId) return;
  if (!confirm('Stop the running build?')) return;
  try {
    var r = await window.api.dev.stopBuild(devBuildId);
    if (r && !r.success) alert('Stop failed: ' + (r.error || 'unknown'));
  } catch (err) {
    alert('Stop failed: ' + err.message);
  }
});

on(btnDevBuildRescan, 'click', async function () {
  if (!devLastProjectPath) return;
  try {
    var res = await window.api.dev.scanArtifacts(devLastProjectPath);
    devBuildArtifactsList = (res && res.artifacts) || [];
    renderArtifacts();
  } catch (err) {
    alert('Scan failed: ' + err.message);
  }
});

// Build streaming listener
if (window.api && window.api.dev && window.api.dev.onBuildOutput) {
  window.api.dev.onBuildOutput(function (payload) {
    if (!payload) return;
    if (devBuildId && payload.buildId !== devBuildId) return;

    if (payload.type === 'exit') {
      if (devBuildLog) {
        devBuildLog.textContent += '\n[Build exited with code ' + payload.code + ']\n';
        devBuildLog.scrollTop = devBuildLog.scrollHeight;
      }
      if (payload.code === 0) {
        setBuildStatus('stopped', '✅ Build complete');
        devBuildArtifactsList = payload.artifacts || [];
        renderArtifacts();
      } else {
        setBuildStatus('failed', '🔴 Build failed (code ' + payload.code + ')');
      }
      if (btnDevBuildRun) btnDevBuildRun.disabled = false;
      if (btnDevBuildStop) btnDevBuildStop.disabled = true;
      devBuildId = null;
    } else {
      if (devBuildLog) {
        devBuildLog.textContent += payload.data || '';
        devBuildLog.scrollTop = devBuildLog.scrollHeight;
      }
    }
  });
}

// ============ DEVELOPER MODE: UPDATE SYSTEM (Phase 10) ============
async function loadDevUpdate(pathStr) {
  if (!devUpdateReadiness) return;
  devUpdateReadiness.innerHTML = '<em style="color:#888;">Checking readiness...</em>';
  if (devUpdateResult) devUpdateResult.style.display = 'none';

  try {
    var res = await window.api.dev.detectUpdate(pathStr);
    devUpdateInfo = res || { applicable: false, checks: [] };
    renderUpdateReadiness();

    if (devUpdateInfo.releasesFolder) {
      if (devUpdateReleasesPath) devUpdateReleasesPath.value = devUpdateInfo.releasesFolder;
      if (btnDevUpdateOpenFolder) btnDevUpdateOpenFolder.disabled = false;
    } else {
      if (devUpdateReleasesPath) devUpdateReleasesPath.value = '';
      if (btnDevUpdateOpenFolder) btnDevUpdateOpenFolder.disabled = true;
    }
  } catch (err) {
    devUpdateReadiness.innerHTML = '<div style="color:#c0392b;">⚠ ' + escapeHtml(err.message) + '</div>';
  }
}

function renderUpdateReadiness() {
  if (!devUpdateReadiness || !devUpdateInfo) return;

  if (!devUpdateInfo.applicable) {
    devUpdateReadiness.innerHTML = '<div style="color:#888;">' + escapeHtml(devUpdateInfo.reason || 'Update system not applicable for this project.') + '</div>';
    return;
  }

  var html = '<div class="dev-precheck-header">UPDATE READINESS</div>';
  devUpdateInfo.checks.forEach(function (c) {
    var cls = 'dev-precheck-row' + (c.ok ? '' : ' pc-warn');
    var icon = c.ok ? '✅' : '⚠';
    html += '<div class="' + cls + '"><span class="pc-icon">' + icon + '</span><span class="pc-label">' + escapeHtml(c.label) + '</span><span class="pc-detail">' + escapeHtml(c.detail) + '</span></div>';
  });
  if (devUpdateInfo.ready) {
    html += '<div style="margin-top:8px; color:#2e7d32; font-weight:600;">✓ Ready to publish updates.</div>';
  } else {
    html += '<div style="margin-top:8px; color:#b8860b;">⚠ Some steps are missing. See above.</div>';
  }
  devUpdateReadiness.innerHTML = html;
}

on(btnDevUpdateChoose, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  var res = await window.api.dev.chooseReleasesFolder();
  if (!res || res.canceled) return;
  if (res.error) { alert('Choose failed: ' + res.error); return; }

  try {
    await window.api.dev.saveReleasesFolder({
      projectPath: devLastProjectPath,
      folder: res.folder
    });
    if (devUpdateReleasesPath) devUpdateReleasesPath.value = res.folder;
    if (btnDevUpdateOpenFolder) btnDevUpdateOpenFolder.disabled = false;
    await loadDevUpdate(devLastProjectPath);
  } catch (err) {
    alert('Save failed: ' + err.message);
  }
});

on(btnDevUpdatePublish, 'click', async function () {
  if (!devLastProjectPath) { alert('Select a project first.'); return; }
  if (!devUpdateReleasesPath || !devUpdateReleasesPath.value) {
    alert('Choose a releases folder first.');
    return;
  }

  var msg = 'Publish current build artifacts to:\n\n  ' + devUpdateReleasesPath.value + '\n\n' +
    'All .exe, .blockmap, and .yml files from the build output will be copied there.\n\nProceed?';
  if (!confirm(msg)) return;

  if (devUpdateResult) {
    devUpdateResult.style.display = 'block';
    devUpdateResult.className = 'dev-update-result-warn';
    devUpdateResult.textContent = 'Publishing...';
  }

  try {
    var res = await window.api.dev.publishUpdate({
      projectPath: devLastProjectPath,
      releasesFolder: devUpdateReleasesPath.value
    });
    if (devUpdateResult) {
      devUpdateResult.style.display = 'block';
      if (res && res.success) {
        devUpdateResult.className = 'dev-update-result-ok';
        var lines = ['✓ Published ' + res.count + ' artifact(s) to releases folder.'];
        if (res.copied && res.copied.length > 0) {
          res.copied.forEach(function (p) { lines.push('  - ' + p); });
        }
        if (res.errors && res.errors.length > 0) {
          lines.push('');
          lines.push('Errors:');
          res.errors.forEach(function (e) { lines.push('  ✗ ' + e); });
        }
        devUpdateResult.textContent = lines.join('\n');
      } else {
        devUpdateResult.className = 'dev-update-result-err';
        devUpdateResult.textContent = '✗ ' + ((res && res.error) || 'unknown error');
      }
    }
    await loadDevUpdate(devLastProjectPath);
  } catch (err) {
    if (devUpdateResult) {
      devUpdateResult.style.display = 'block';
      devUpdateResult.className = 'dev-update-result-err';
      devUpdateResult.textContent = '✗ ' + err.message;
    }
  }
});

on(btnDevUpdateOpenFolder, 'click', function () {
  if (!devUpdateReleasesPath || !devUpdateReleasesPath.value) return;
  window.api.dev.openArtifactFolder(devUpdateReleasesPath.value);
});

// ============ LOCAL AI WORKSPACE (Phase 1) ============
var aiActiveProviderId = null;
var aiActiveModelId = null;
var aiChatHistory = [];
var aiCurrentStreamId = null;

var aiProviderSelect = $('ai-provider-select');
var btnAiAddProvider = $('btn-ai-add-provider');
var btnAiConnect = $('btn-ai-connect');
var aiStatus = $('ai-status');
var aiModelSelect = $('ai-model-select');
var btnAiRefreshModels = $('btn-ai-refresh-models');
var aiChatMessages = $('ai-chat-messages');
var aiChatInput = $('ai-chat-input');
var btnAiSend = $('btn-ai-send');
var aiAllowWrite = $('ai-allow-write');
var aiAllowExecute = $('ai-allow-execute');

// Register streaming events ONCE
if (window.api && window.api.ai) {
  window.api.ai.onStreamChunk(function (payload) {
    if (payload.streamId !== aiCurrentStreamId) return;
    var el = document.getElementById('active-ai-msg');
    if (el) {
      el.textContent += payload.chunk;
      aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
    }
  });

  window.api.ai.onStreamEnd(function (payload) {
    if (payload.streamId !== aiCurrentStreamId) return;
    aiCurrentStreamId = null;
    var el = document.getElementById('active-ai-msg');
    if (el) {
      el.removeAttribute('id');
      if (!el.textContent || el.textContent === '...') {
        el.textContent = payload.content || '(empty response)';
      }
      aiChatHistory.push({ role: 'assistant', content: payload.content || '' });
    }
    enableAIChatInput(true);
  });

  window.api.ai.onStreamError(function (payload) {
    if (payload.streamId !== aiCurrentStreamId) return;
    aiCurrentStreamId = null;
    var el = document.getElementById('active-ai-msg');
    if (el) {
      el.removeAttribute('id');
      el.className = 'ai-message error';
      el.textContent = '❌ Stream Error: ' + payload.error;
    }
    enableAIChatInput(true);
  });
}

async function initAIWorkspace() {
  if (!aiProviderSelect) return;
  await loadAIProviders();
}

async function loadAIProviders() {
  try {
    var res = await window.api.ai.listProviders();
    aiProviderSelect.innerHTML = '<option value="">-- Select Provider --</option>';
    res.providers.forEach(function (p) {
      var opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label + ' (' + p.type + ')';
      aiProviderSelect.appendChild(opt);
    });
    
    if (res.activeProviderId) {
      aiProviderSelect.value = res.activeProviderId;
      aiActiveProviderId = res.activeProviderId;
      await updateAIConnectionStatus();
    } else {
      aiActiveProviderId = null;
      updateAIConnectionUI('disconnected');
    }
  } catch (err) {
    console.error('Failed to load providers', err);
  }
}

async function updateAIConnectionStatus() {
  if (!aiActiveProviderId) {
    updateAIConnectionUI('disconnected');
    return;
  }
  
  var res = await window.api.ai.listProviders();
  var p = res.providers.find(function(x) { return x.id === aiActiveProviderId; });
  if (!p) {
    updateAIConnectionUI('disconnected');
    return;
  }

  updateAIConnectionUI(p.status, p.lastError);
}

function updateAIConnectionUI(status, err) {
  if (status === 'connected') {
    aiStatus.textContent = '🟢 Connected';
    aiStatus.style.color = '#2e7d32';
    btnAiConnect.textContent = 'Disconnect';
    aiModelSelect.disabled = false;
    btnAiRefreshModels.disabled = false;
    loadAIModels();
  } else if (status === 'error') {
    aiStatus.textContent = '🔴 Error: ' + (err || 'Unknown');
    aiStatus.style.color = '#c0392b';
    btnAiConnect.textContent = 'Connect';
    aiModelSelect.disabled = true;
    btnAiRefreshModels.disabled = true;
  } else {
    aiStatus.textContent = '⚪ Disconnected';
    aiStatus.style.color = '#666';
    btnAiConnect.textContent = 'Connect';
    aiModelSelect.disabled = true;
    btnAiRefreshModels.disabled = true;
  }
}

async function loadAIModels() {
  if (!aiActiveProviderId) return;
  aiModelSelect.innerHTML = '<option value="">Loading models...</option>';
  try {
    var res = await window.api.ai.listModels(aiActiveProviderId);
    if (res.error) throw new Error(res.error);
    
    aiModelSelect.innerHTML = '';
    if (!res.models || res.models.length === 0) {
      aiModelSelect.innerHTML = '<option value="">No models found</option>';
      aiActiveModelId = null;
      enableAIChatInput(false);
      return;
    }
    
    res.models.forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.name + (m.size ? ' (' + Math.round(m.size/1024/1024) + ' MB)' : '');
      aiModelSelect.appendChild(opt);
    });
    
    aiActiveModelId = res.models[0].id;
    aiModelSelect.value = aiActiveModelId;
    enableAIChatInput(true);
  } catch (err) {
    aiModelSelect.innerHTML = '<option value="">Error loading models</option>';
    aiActiveModelId = null;
    enableAIChatInput(false);
    console.error(err);
  }
}

function enableAIChatInput(enabled) {
  aiChatInput.disabled = !enabled;
  btnAiSend.disabled = !enabled;
}

on(aiProviderSelect, 'change', async function () {
  aiActiveProviderId = this.value;
  if (aiActiveProviderId) {
    await window.api.ai.setActiveProvider(aiActiveProviderId);
  }
  await updateAIConnectionStatus();
});

on(btnAiConnect, 'click', async function () {
  if (!aiActiveProviderId) return alert('Select a provider first.');
  var isConnected = aiStatus.textContent.indexOf('Connected') !== -1;
  
  btnAiConnect.disabled = true;
  aiStatus.textContent = '🟡 Connecting...';
  
  try {
    if (isConnected) {
      await window.api.ai.disconnectProvider(aiActiveProviderId);
    } else {
      var res = await window.api.ai.connectProvider(aiActiveProviderId);
      if (!res.success) {
        alert('Connection failed: ' + res.error);
      }
    }
    await updateAIConnectionStatus();
  } catch (err) {
    alert(err.message);
    await updateAIConnectionStatus();
  } finally {
    btnAiConnect.disabled = false;
  }
});

on(btnAiRefreshModels, 'click', function () {
  loadAIModels();
});

on(aiModelSelect, 'change', function () {
  aiActiveModelId = this.value;
});

on(btnAiAddProvider, 'click', async function () {
  var type = await inputDialog("Provider type (lmstudio / ollama / openai-compatible):", "lmstudio");
  if (!type) return;
  
  var defaultEndpoint = type === 'lmstudio' ? 'http://127.0.0.1:1234/v1' : (type === 'ollama' ? 'http://127.0.0.1:11434' : 'http://127.0.0.1:8080/v1');
  var endpoint = await inputDialog("Endpoint URL:", defaultEndpoint);
  if (!endpoint) return;
  
  var res = await window.api.ai.addProvider({ type: type, endpoint: endpoint, label: type });
  if (res.success) {
    await loadAIProviders();
    aiProviderSelect.value = res.provider.id;
    aiActiveProviderId = res.provider.id;
    await window.api.ai.setActiveProvider(aiActiveProviderId);
    await updateAIConnectionStatus();
  } else {
    alert('Failed to add: ' + res.error);
  }
});

on(btnAiSend, 'click', async function () {
  var text = aiChatInput.value.trim();
  if (!text) return;
  if (!aiActiveProviderId || !aiActiveModelId) return alert('Select provider and model.');

  var userDiv = document.createElement('div');
  userDiv.className = 'ai-message user';
  userDiv.textContent = text;
  aiChatMessages.appendChild(userDiv);
  aiChatInput.value = '';

  var aiDiv = document.createElement('div');
  aiDiv.className = 'ai-message ai';
  aiDiv.id = 'active-ai-msg';
  aiDiv.textContent = '...';
  aiChatMessages.appendChild(aiDiv);
  aiChatMessages.scrollTop = aiChatMessages.scrollHeight;

  aiChatHistory.push({ role: 'user', content: text });
  enableAIChatInput(false);

  // --- AI Phase 2: Inject Project Memory ---
  var messagesToSend = [...aiChatHistory]; // copy
  if (devLastProjectPath) {
    try {
      var mem = await window.api.ai.loadMemory(devLastProjectPath);
      if (mem && mem.identity) {
        // Build a system prompt from memory
        var sysPrompt = `You are a local AI coding assistant running inside App Maker.\n` +
          `Current Project: ${mem.identity.name}\n` +
          `Tech Stack: ${mem.identity.types.join(', ')}\n` +
          `Project Rules:\n- ${mem.rules.join('\n- ')}\n\n` +
          `Always keep these project rules in mind while answering.`;
          
        // Prepend system message
        messagesToSend.unshift({ role: 'system', content: sysPrompt });
      }
    } catch(e) {
      console.warn('Could not load memory for context', e);
    }
  }
  // -----------------------------------------

   try {
            var res = await window.api.ai.agentChat({
      providerId: aiActiveProviderId,
      model: aiActiveModelId,
      projectPath: devLastProjectPath,
      history: aiChatHistory.slice(0, -1),
      message: text,
      allowWrite: aiAllowWrite ? aiAllowWrite.checked : false,
      allowExecute: aiAllowExecute ? aiAllowExecute.checked : false
    });

    if (res.error) throw new Error(res.error);
    
    // Remove '...' and show final text
    aiDiv.removeAttribute('id');
    if (res.content) {
      aiDiv.textContent = res.content;
      aiChatHistory.push({ role: 'assistant', content: res.content });
    } else {
      aiDiv.textContent = "(No response text)";
    }
    
  } catch (err) {
    aiDiv.className = 'ai-message error';
    aiDiv.textContent = '❌ Error: ' + err.message;
    aiDiv.removeAttribute('id');
  } finally {
    enableAIChatInput(true);
  }
});

// --- AI Memory Editor Modal Logic ---
var aiMemoryBadge = $('ai-memory-badge');
var aiMemoryModal = $('ai-memory-modal');
var aiMemoryClose = $('ai-memory-close');
var aiMemName = $('ai-mem-name');
var aiMemRules = $('ai-mem-rules');
var aiMemState = $('ai-mem-state');
var btnAiMemSave = $('btn-ai-mem-save');

var currentLoadedMemory = null;

if (aiMemoryBadge) {
  // Make badge look clickable
  aiMemoryBadge.style.cursor = 'pointer';
  aiMemoryBadge.title = 'Click to view/edit project memory';
  
  aiMemoryBadge.addEventListener('click', async function () {
    if (!devLastProjectPath) return;
    var mem = await window.api.ai.loadMemory(devLastProjectPath);
    if (mem) {
      currentLoadedMemory = mem;
      aiMemName.value = mem.identity?.name || '';
      aiMemRules.value = (mem.rules || []).join('\n');
      aiMemState.value = mem.state?.currentFocus || '';
      aiMemoryModal.style.display = 'block';
    } else {
      alert('No memory found for this project.');
    }
  });
}

if (aiMemoryClose) {
  aiMemoryClose.addEventListener('click', function () {
    aiMemoryModal.style.display = 'none';
  });
}

if (btnAiMemSave) {
  btnAiMemSave.addEventListener('click', async function () {
    if (!devLastProjectPath || !currentLoadedMemory) return;
    
    // Update the memory object
    currentLoadedMemory.identity.name = aiMemName.value.trim();
    currentLoadedMemory.rules = aiMemRules.value.split('\n').map(r => r.trim()).filter(r => r !== '');
    currentLoadedMemory.state.currentFocus = aiMemState.value.trim();
    currentLoadedMemory._meta.updatedAt = new Date().toISOString();

    var res = await window.api.ai.saveMemory({
      projectPath: devLastProjectPath,
      memory: currentLoadedMemory
    });

    if (res.success) {
      alert('✅ Memory saved successfully!');
      aiMemoryModal.style.display = 'none';
    } else {
      alert('❌ Failed to save memory: ' + res.error);
    }
  });
}

// --- Agent Event Listener ---
var aiAgentEventEl = null;
if (window.api && window.api.ai) {
  window.api.ai.onAgentEvent(function (payload) {
    if (!aiChatMessages) return;
    
    // Create a log element if it doesn't exist for this message
    if (!aiAgentEventEl) {
      aiAgentEventEl = document.createElement('div');
      aiAgentEventEl.className = 'ai-message system';
      aiAgentEventEl.style.alignSelf = 'flex-start';
      aiAgentEventEl.style.fontFamily = 'monospace';
      aiAgentEventEl.style.fontSize = '12px';
      aiAgentEventEl.style.backgroundColor = '#f0f0f0';
      aiAgentEventEl.style.padding = '8px';
      aiAgentEventEl.style.borderRadius = '4px';
      aiAgentEventEl.style.borderLeft = '3px solid #007acc';
      aiChatMessages.appendChild(aiAgentEventEl);
    }

    if (payload.type === 'status') {
      aiAgentEventEl.innerHTML += `<div style="color:#666;">⏳ ${payload.message}</div>`;
    } else if (payload.type === 'tool_start') {
      aiAgentEventEl.innerHTML += `<div style="color:#007acc; font-weight:bold; margin-top:4px;">🛠️ Calling tool: ${payload.name}</div>`;
    } else if (payload.type === 'tool_result') {
      var shortRes = JSON.stringify(payload.result).substring(0, 100);
      if (shortRes.length === 100) shortRes += '...';
      
      var resHtml = `<div style="color:#2e7d32;">✅ Result: ${escapeHtml(shortRes)}</div>`;
      
      // If it's a browser screenshot, show the image inline
      if (payload.name === 'browser_screenshot' && payload.result.result && payload.result.result.includes('Screenshot saved to:')) {
        var match = payload.result.result.match(/Screenshot saved to: ([^\n]+)/);
        if (match && match[1]) {
          var imgPath = match[1].replace(/\\/g, '/');
          resHtml += `<div style="margin-top: 8px; border: 1px solid #ccc; max-width: 300px;">
                        <img src="file:///${imgPath}" style="width: 100%; display: block;" alt="Screenshot">
                      </div>`;
        }
      }
      aiAgentEventEl.innerHTML += resHtml;
    }    
 else if (payload.type === 'error') {
      aiAgentEventEl.innerHTML += `<div style="color:#c0392b;">❌ Error: ${escapeHtml(payload.message)}</div>`;
    }
    aiChatMessages.scrollTop = aiChatMessages.scrollHeight;
  });
}

// Initialize AI workspace on load
initAIWorkspace();

// --- YE NAYA CODE YAHAN ADD KAR ---
async function loadTaskHistory() {
  if (!devLastProjectPath) return;
  var historyList = $('ai-task-history-list');
  if (!historyList) return;

  try {
    var tasks = await window.api.ai.loadTaskHistory(devLastProjectPath);
    
    if (!tasks || tasks.length === 0) {
      historyList.innerHTML = '<em style="color:#888;">No tasks recorded yet.</em>';
      return;
    }

    historyList.innerHTML = '';
    // Newest first
    tasks.slice().reverse().forEach(t => {
      var div = document.createElement('div');
      div.style.borderBottom = '1px solid #eee';
      div.style.padding = '6px 0';
      var statusColor = t.status === 'completed' ? '#2e7d32' : '#b8860b';
      var timeStr = t.startTime ? new Date(t.startTime).toLocaleTimeString() : 'Unknown time';
      
      var details = document.createElement('details');
      var summary = document.createElement('summary');
      summary.innerHTML = `<b>[${timeStr}]</b> ${escapeHtml(t.userRequest || 'No prompt')} <br>
                           <span style="color:${statusColor}">Status: ${t.status || 'unknown'}</span>`;
      details.appendChild(summary);
      
      var eventsDiv = document.createElement('div');
      eventsDiv.style.margin = '8px 0 8px 15px';
      eventsDiv.style.borderLeft = '2px solid #ccc';
      eventsDiv.style.paddingLeft = '10px';
      
      if (t.events && t.events.length > 0) {
        t.events.forEach(e => {
          var eDiv = document.createElement('div');
          eDiv.style.marginBottom = '4px';
          var eType = e.type || 'event';
          if (eType === 'tool_request') {
            eDiv.innerHTML = `<span style="color:#007acc;">🛠️ Tool Request: ${e.tool}</span><br><span style="color:#666; font-size:11px;">${escapeHtml(e.args)}</span>`;
          } else if (eType === 'tool_result') {
            eDiv.innerHTML = `<span style="color:${e.success ? '#2e7d32' : '#c0392b'};">${e.success ? '✅' : '❌'} Result: ${e.tool}</span><br><span style="color:#666; font-size:11px;">${escapeHtml(e.result)}</span>`;
          } else {
            eDiv.innerHTML = `<span>${escapeHtml(JSON.stringify(e))}</span>`;
          }
          eventsDiv.appendChild(eDiv);
        });
      } else {
        eventsDiv.innerHTML = '<em>No detailed events saved.</em>';
      }
      
      details.appendChild(eventsDiv);
      div.appendChild(details);
      historyList.appendChild(div);
    });
    
  } catch (e) {
    console.error('Failed to load history', e);
  }
}
// ----------------------------------

showScreen('screen-paste');