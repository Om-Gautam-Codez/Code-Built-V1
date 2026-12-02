// dev/devUpdate.js
// Phase 10: Update System — detect readiness + publish artifacts to releases folder.

const fs = require('fs-extra');
const path = require('path');

function configPath(projectPath) {
  return path.join(projectPath, '.devmode', 'update.json');
}

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function loadConfig(projectPath) {
  try {
    const p = configPath(projectPath);
    if (!fs.existsSync(p)) return { releasesFolder: '' };
    const data = safeReadJson(p);
    return { releasesFolder: (data && data.releasesFolder) || '' };
  } catch (e) {
    return { releasesFolder: '' };
  }
}

function saveConfig(projectPath, cfg) {
  try {
    const dir = path.join(projectPath, '.devmode');
    fs.ensureDirSync(dir);
    fs.writeFileSync(configPath(projectPath), JSON.stringify(cfg, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function hasPublishConfig(projectPath) {
  // Check package.json build.publish
  const pkgPath = path.join(projectPath, 'package.json');
  if (fs.existsSync(pkgPath)) {
    const pkg = safeReadJson(pkgPath);
    if (pkg && pkg.build && pkg.build.publish) return { found: true, source: 'package.json' };
  }
  // Check external builder configs
  const candidates = ['electron-builder.yml', 'electron-builder.yaml', 'electron-builder.json', 'electron-builder.config.js', 'electron-builder.config.cjs'];
  for (const name of candidates) {
    const p = path.join(projectPath, name);
    if (fs.existsSync(p)) {
      if (name.endsWith('.json')) {
        const data = safeReadJson(p);
        if (data && data.publish) return { found: true, source: name };
      } else if (name.endsWith('.yml') || name.endsWith('.yaml')) {
        try {
          const text = fs.readFileSync(p, 'utf8');
          if (/^\s*publish\s*:/m.test(text)) return { found: true, source: name };
        } catch (e) {}
      } else {
        // JS config — just flag as present
        try {
          const text = fs.readFileSync(p, 'utf8');
          if (/publish\s*:/.test(text)) return { found: true, source: name };
        } catch (e) {}
      }
    }
  }
  return { found: false, source: null };
}

function hasUpdaterDep(projectPath) {
  const pkgPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(pkgPath)) return false;
  const pkg = safeReadJson(pkgPath) || {};
  const deps = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {});
  return !!deps['electron-updater'];
}

function detectUpdaterReadiness(projectPath) {
  if (!projectPath) return { error: 'No path' };
  if (!fs.existsSync(projectPath)) return { error: 'Path not found' };

  const pkgPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return { applicable: false, reason: 'No package.json — update system not applicable.' };
  }

  const updaterInstalled = hasUpdaterDep(projectPath);
  const publishInfo = hasPublishConfig(projectPath);
  const identityPath = path.join(projectPath, '.devmode', 'identity.json');
  const identity = fs.existsSync(identityPath) ? safeReadJson(identityPath) : null;

  const cfg = loadConfig(projectPath);

  const checks = [
    { key: 'updater', ok: updaterInstalled, label: 'electron-updater installed', detail: updaterInstalled ? 'Detected in package.json' : 'Run: npm install electron-updater' },
    { key: 'publish', ok: publishInfo.found, label: 'Publish config detected', detail: publishInfo.found ? ('Found in ' + publishInfo.source) : 'Add "publish" to electron-builder config' },
    { key: 'appId', ok: !!(identity && identity.appId), label: 'App ID set', detail: (identity && identity.appId) || 'Configure in App Identity' },
    { key: 'version', ok: !!(identity && identity.version), label: 'Version set', detail: (identity && identity.version) || 'Configure in App Identity' },
    { key: 'releases', ok: !!(cfg.releasesFolder && fs.existsSync(cfg.releasesFolder)), label: 'Releases folder configured', detail: cfg.releasesFolder || 'Choose a folder below' }
  ];

  const ready = checks.every(function (c) { return c.ok; });

  return {
    applicable: true,
    ready: ready,
    checks: checks,
    releasesFolder: cfg.releasesFolder || '',
    updaterInstalled: updaterInstalled,
    publishInfo: publishInfo,
    identity: identity
  };
}

function publishToReleases(projectPath, releasesFolder) {
  if (!projectPath) return { success: false, error: 'No project path' };
  if (!releasesFolder) return { success: false, error: 'No releases folder' };

  try { fs.ensureDirSync(releasesFolder); } catch (e) {
    return { success: false, error: 'Cannot create releases folder: ' + e.message };
  }

  // Look for artifacts in common output dirs
  const candidates = ['dist', 'release', 'out'];
  let artifacts = [];
  const neededExts = ['.exe', '.blockmap', '.yml', '.yaml'];
  for (const dirName of candidates) {
    const full = path.join(projectPath, dirName);
    if (!fs.existsSync(full)) continue;
    try {
      const entries = fs.readdirSync(full, { withFileTypes: true });
      entries.forEach(function (e) {
        if (!e.isFile()) return;
        const ext = path.extname(e.name).toLowerCase();
        if (neededExts.indexOf(ext) !== -1) {
          artifacts.push(path.join(full, e.name));
        }
      });
    } catch (e) {}
    if (artifacts.length > 0) break; // use first dir with results
  }

  if (artifacts.length === 0) {
    return { success: false, error: 'No build artifacts found in dist/, release/, or out/. Run a build first.' };
  }

  const copied = [];
  const errors = [];
  artifacts.forEach(function (src) {
    const dest = path.join(releasesFolder, path.basename(src));
    try {
      fs.copyFileSync(src, dest);
      copied.push(dest);
    } catch (e) {
      errors.push(path.basename(src) + ': ' + e.message);
    }
  });

  // Save releases folder to config
  saveConfig(projectPath, { releasesFolder: releasesFolder });

  return {
    success: true,
    copied: copied,
    errors: errors,
    count: copied.length
  };
}

module.exports = {
  detectUpdaterReadiness,
  publishToReleases,
  loadConfig,
  saveConfig
};