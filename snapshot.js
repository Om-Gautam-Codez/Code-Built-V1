const fs = require('fs-extra');
const path = require('path');
const AdmZip = require('adm-zip');

// Folders that should NEVER be included in snapshots
// (large, generated, or app-internal)
const EXCLUDE_DIRS = ['.snapshots', '.devmode', 'node_modules', '.git', 'dist', 'out', 'release'];

function shouldExclude(name) {
  return EXCLUDE_DIRS.indexOf(name) !== -1;
}

// Manual recursive walker — safer than adm-zip's addLocalFolder
// (addLocalFolder chokes on some binary files)
function addDirToZip(zip, dir, zipPath) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (e) {
    return;
  }
  for (const entry of entries) {
    if (shouldExclude(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = zipPath ? zipPath + '/' + entry.name : entry.name;
    try {
      if (entry.isDirectory()) {
        addDirToZip(zip, full, rel);
      } else if (entry.isFile()) {
        zip.addFile(rel, fs.readFileSync(full));
      }
      // symlinks / sockets / etc. — skip silently
    } catch (e) {
      // If a single file is unreadable, skip it — don't fail whole snapshot
      console.warn('[snapshot] skipping:', full, e.message);
    }
  }
}

// Same walker but for copying to a folder
function copyDirExcluding(src, dst) {
  fs.ensureDirSync(dst);
  let entries = [];
  try {
    entries = fs.readdirSync(src, { withFileTypes: true });
  } catch (e) {
    return;
  }
  for (const entry of entries) {
    if (shouldExclude(entry.name)) continue;
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    try {
      if (entry.isDirectory()) {
        copyDirExcluding(s, d);
      } else if (entry.isFile()) {
        fs.copyFileSync(s, d);
      }
    } catch (e) {
      console.warn('[snapshot] copy skip:', s, e.message);
    }
  }
}

async function createSnapshot(basePath, type = 'zip') {
  const snapshotsDir = path.join(basePath, '.snapshots');
  fs.ensureDirSync(snapshotsDir);
  const timestamp = Date.now();

  if (type === 'zip') {
    const snapshotName = `snapshot_${timestamp}.zip`;
    const snapshotPath = path.join(snapshotsDir, snapshotName);
    const zip = new AdmZip();
    addDirToZip(zip, basePath, '');
    zip.writeZip(snapshotPath);
    return snapshotPath;
  } else {
    const snapshotFolder = path.join(snapshotsDir, `snapshot_${timestamp}`);
    fs.ensureDirSync(snapshotFolder);
    copyDirExcluding(basePath, snapshotFolder);
    return snapshotFolder;
  }
}

async function restoreSnapshot(snapshotPath, basePath) {
  // Wipe project except excluded dirs
  const entries = fs.readdirSync(basePath);
  for (const entry of entries) {
    if (shouldExclude(entry)) continue;
    fs.removeSync(path.join(basePath, entry));
  }

  if (snapshotPath.endsWith('.zip')) {
    const zip = new AdmZip(snapshotPath);
    zip.extractAllTo(basePath, true);
  } else {
    copyDirExcluding(snapshotPath, basePath);
  }
}

async function deleteSnapshot(snapshotPath) {
  fs.removeSync(snapshotPath);
}

module.exports = { createSnapshot, restoreSnapshot, deleteSnapshot };