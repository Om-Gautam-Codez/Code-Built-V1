// dev/devBuild.js
// Phase 9: Build/release detection + artifact scanning.

const fs = require('fs');
const path = require('path');

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function detectPackageManager(projectPath) {
  if (fs.existsSync(path.join(projectPath, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(projectPath, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(projectPath, 'bun.lockb'))) return 'bun';
  return 'npm';
}

const BUILD_PATTERNS = [
  /^build:win$/i, /^build:windows$/i, /^dist:win$/i,
  /^build:electron$/i, /^build:desktop$/i,
  /^package:win$/i, /^release:win$/i,
  /^build$/i, /^dist$/i, /^package$/i, /^pack$/i, /^release$/i, /^make$/i,
  /^electron:build$/i, /^electron:package$/i
];

function detectBuildCommands(projectPath) {
  if (!projectPath) return { applicable: false, error: 'No path' };
  if (!fs.existsSync(projectPath)) return { applicable: false, error: 'Path not found' };

  const pkgPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return { applicable: false, reason: 'No package.json — build not applicable.' };
  }
  const pkg = safeReadJson(pkgPath) || {};
  const scripts = pkg.scripts || {};
  const deps = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {});
  const pm = detectPackageManager(projectPath);

  const hasElectronBuilder = !!deps['electron-builder'];
  const hasElectronForge = !!deps['@electron-forge/cli'];
  const hasElectronVite = !!deps['electron-vite'] || !!deps.electron;

  const commands = [];
  Object.keys(scripts).forEach(function (name) {
    if (BUILD_PATTERNS.some(function (re) { return re.test(name); })) {
      const isWin = /win|windows/i.test(name);
      const isExplicit = /build:|dist:|package:|release:/i.test(name);
      commands.push({
        name: name,
        script: scripts[name],
        command: pm + ' run ' + name,
        recommended: isWin || isExplicit
      });
    }
  });

  // Sort: recommended first, then longer names
  commands.sort(function (a, b) {
    if (a.recommended && !b.recommended) return -1;
    if (!a.recommended && b.recommended) return 1;
    return a.name.localeCompare(b.name);
  });

  // Fallback if electron-builder present but no script
  if (commands.length === 0 && hasElectronBuilder) {
    commands.push({
      name: 'electron-builder --win',
      script: 'npx electron-builder --win',
      command: 'npx electron-builder --win',
      recommended: true
    });
  }

  return {
    applicable: commands.length > 0,
    packageManager: pm,
    hasElectronBuilder: hasElectronBuilder,
    hasElectronForge: hasElectronForge,
    hasElectronVite: hasElectronVite,
    commands: commands,
    reason: commands.length === 0 ? 'No build scripts detected. Add a "build:win" or "dist" script to package.json.' : ''
  };
}

const ARTIFACT_EXTS = ['.exe', '.msi', '.dmg', '.appimage', '.deb', '.rpm', '.zip', '.appx', '.blockmap'];
const ARTIFACT_DIRS = ['dist', 'release', 'out', 'build-output', 'build'];

function scanDirForArtifacts(dir, out, depth) {
  if (depth <= 0) return;
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      // Skip node_modules and hidden dirs
      if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
      scanDirForArtifacts(full, out, depth - 1);
    } else if (e.isFile()) {
      const ext = path.extname(e.name).toLowerCase();
      if (ARTIFACT_EXTS.indexOf(ext) === -1) continue;
      let size = 0, mtime = null;
      try { const st = fs.statSync(full); size = st.size; mtime = st.mtime.toISOString(); } catch (er) {}
      out.push({
        name: e.name,
        path: full,
        sizeBytes: size,
        modifiedAt: mtime,
        ext: ext
      });
    }
  }
}

function scanArtifacts(projectPath) {
  if (!projectPath || !fs.existsSync(projectPath)) return { artifacts: [] };
  const artifacts = [];
  for (const dirName of ARTIFACT_DIRS) {
    const full = path.join(projectPath, dirName);
    if (!fs.existsSync(full)) continue;
    try {
      const st = fs.statSync(full);
      if (!st.isDirectory()) continue;
    } catch (e) { continue; }
    scanDirForArtifacts(full, artifacts, 4);
  }
  // Sort newest first
  artifacts.sort(function (a, b) {
    if (a.modifiedAt && b.modifiedAt) return b.modifiedAt.localeCompare(a.modifiedAt);
    return 0;
  });
  return { artifacts: artifacts };
}

module.exports = {
  detectBuildCommands,
  scanArtifacts
};