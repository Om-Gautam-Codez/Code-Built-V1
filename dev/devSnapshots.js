// dev/devSnapshots.js
// Phase 7: Dev Mode snapshots (separate from AI Import's .snapshots/).
// Stored in <project>/.devmode/snapshots/*.zip
// Metadata in <project>/.devmode/snapshots.json
// Excludes: .devmode, .snapshots, node_modules, .git

const fs = require('fs-extra');
const path = require('path');
const AdmZip = require('adm-zip');

const EXCLUDE_DIRS = ['.devmode', '.snapshots', 'node_modules', '.git', 'dist', 'out', 'release'];

function metadataPath(projectPath) {
  return path.join(projectPath, '.devmode', 'snapshots.json');
}

function snapshotsDir(projectPath) {
  return path.join(projectPath, '.devmode', 'snapshots');
}

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function loadMetadata(projectPath) {
  try {
    const p = metadataPath(projectPath);
    if (!fs.existsSync(p)) return { snapshots: [] };
    const data = safeReadJson(p);
    return (data && Array.isArray(data.snapshots)) ? data : { snapshots: [] };
  } catch (e) {
    return { snapshots: [] };
  }
}

function saveMetadata(projectPath, metadata) {
  const dir = path.join(projectPath, '.devmode');
  fs.ensureDirSync(dir);
  fs.writeFileSync(metadataPath(projectPath), JSON.stringify(metadata, null, 2), 'utf8');
}

function makeId() {
  return 'snap-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
}

function shouldExclude(name) {
  return EXCLUDE_DIRS.indexOf(name) !== -1;
}

function addDirToZip(zip, dir, zipPath) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const entry of entries) {
    if (shouldExclude(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = zipPath ? zipPath + '/' + entry.name : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(zip, full, rel);
    } else if (entry.isFile()) {
      try { zip.addFile(rel, fs.readFileSync(full)); } catch (e) {}
    }
  }
}

function createDevSnapshot(projectPath, options) {
  if (!projectPath) return { success: false, error: 'No project path' };
  if (!fs.existsSync(projectPath)) return { success: false, error: 'Project path not found' };

  const opts = options || {};
  const type = opts.type || 'manual';
  const note = String(opts.note || '').trim().slice(0, 300);
  const reason = String(opts.reason || '').trim().slice(0, 300);

  const dir = snapshotsDir(projectPath);
  fs.ensureDirSync(dir);

  const id = makeId();
  const fileName = id + '.zip';
  const snapshotPath = path.join(dir, fileName);

  try {
    const zip = new AdmZip();
    addDirToZip(zip, projectPath, '');
    zip.writeZip(snapshotPath);
  } catch (err) {
    return { success: false, error: 'Failed to create zip: ' + err.message };
  }

  let sizeBytes = 0;
  try { sizeBytes = fs.statSync(snapshotPath).size; } catch (e) {}

  const meta = {
    id: id,
    type: type,
    note: note,
    reason: reason,
    createdAt: new Date().toISOString(),
    snapshotPath: snapshotPath,
    fileName: fileName,
    sizeBytes: sizeBytes
  };

  const metadata = loadMetadata(projectPath);
  metadata.snapshots.unshift(meta);
  try { saveMetadata(projectPath, metadata); } catch (e) {}

  return { success: true, snapshot: meta };
}

function listDevSnapshots(projectPath) {
  const metadata = loadMetadata(projectPath);
  const valid = metadata.snapshots.filter(function (s) {
    try { return s.snapshotPath && fs.existsSync(s.snapshotPath); } catch (e) { return false; }
  });
  return { snapshots: valid };
}

function deleteDevSnapshot(projectPath, snapshotId) {
  const metadata = loadMetadata(projectPath);
  const entry = metadata.snapshots.find(function (s) { return s.id === snapshotId; });
  if (!entry) return { success: false, error: 'Snapshot not found' };
  try { if (fs.existsSync(entry.snapshotPath)) fs.removeSync(entry.snapshotPath); } catch (e) {}
  metadata.snapshots = metadata.snapshots.filter(function (s) { return s.id !== snapshotId; });
  try { saveMetadata(projectPath, metadata); } catch (e) {}
  return { success: true };
}

function restoreDevSnapshot(projectPath, snapshotId) {
  const metadata = loadMetadata(projectPath);
  const entry = metadata.snapshots.find(function (s) { return s.id === snapshotId; });
  if (!entry) return { success: false, error: 'Snapshot not found' };
  if (!fs.existsSync(entry.snapshotPath)) return { success: false, error: 'Snapshot file missing' };

  // 1. Safety snapshot first
  const safety = createDevSnapshot(projectPath, {
    type: 'safety',
    note: 'Auto safety before restore',
    reason: 'Restore of ' + entry.id
  });
  if (!safety.success) {
    return { success: false, error: 'Safety snapshot failed: ' + safety.error };
  }

  // 2. Wipe project except excluded dirs
  let entries = [];
  try { entries = fs.readdirSync(projectPath, { withFileTypes: true }); } catch (e) {}
  for (const e of entries) {
    if (shouldExclude(e.name)) continue;
    try { fs.removeSync(path.join(projectPath, e.name)); } catch (err) {}
  }

  // 3. Extract
  try {
    const zip = new AdmZip(entry.snapshotPath);
    zip.extractAllTo(projectPath, true);
  } catch (err) {
    return {
      success: false,
      error: 'Extraction failed: ' + err.message + '. Safety snapshot: ' + safety.snapshot.id,
      safetySnapshotId: safety.snapshot.id
    };
  }

  return { success: true, safetySnapshotId: safety.snapshot.id };
}

module.exports = {
  createDevSnapshot,
  listDevSnapshots,
  deleteDevSnapshot,
  restoreDevSnapshot
};