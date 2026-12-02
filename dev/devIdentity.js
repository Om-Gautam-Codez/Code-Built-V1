// dev/devIdentity.js
// Phase 8: App Identity — name, appId, version, publisher, logo.

const fs = require('fs-extra');
const path = require('path');

function identityPath(projectPath) {
  return path.join(projectPath, '.devmode', 'identity.json');
}

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function loadIdentity(projectPath) {
  try {
    const p = identityPath(projectPath);
    if (!fs.existsSync(p)) return null;
    return safeReadJson(p);
  } catch (e) { return null; }
}

function saveIdentity(projectPath, identity) {
  try {
    const dir = path.join(projectPath, '.devmode');
    fs.ensureDirSync(dir);
    fs.writeFileSync(identityPath(projectPath), JSON.stringify(identity, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function validateAppId(appId) {
  if (!appId) return { valid: false, reason: 'App ID is required' };
  // Reverse-DNS style: com.company.product — letters, digits, dots, hyphens, underscores
  if (!/^[a-zA-Z][a-zA-Z0-9]*(\.[a-zA-Z][a-zA-Z0-9-]*)+$/.test(appId)) {
    return { valid: false, reason: 'Use reverse-DNS format like com.company.product' };
  }
  return { valid: true };
}

function validateVersion(v) {
  if (!v) return { valid: false, reason: 'Version is required' };
  if (!/^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/.test(v)) {
    return { valid: false, reason: 'Use semantic versioning like 1.0.0' };
  }
  return { valid: true };
}

// Suggested defaults from package.json
function suggestIdentity(projectPath) {
  const pkgPath = path.join(projectPath, 'package.json');
  const pkg = fs.existsSync(pkgPath) ? safeReadJson(pkgPath) : null;
  const suggestions = {
    appName: '',
    appId: '',
    version: '1.0.0',
    publisher: '',
    logoPath: ''
  };
  if (pkg) {
    suggestions.appName = (pkg.build && pkg.build.productName) || pkg.name || '';
    suggestions.appId = (pkg.build && pkg.build.appId) || '';
    suggestions.version = pkg.version || '1.0.0';
    suggestions.publisher = (pkg.author && (typeof pkg.author === 'string' ? pkg.author : pkg.author.name)) || '';
  }
  // If build/icon.png exists, mark it
  const buildIcon = path.join(projectPath, 'build', 'icon.png');
  if (fs.existsSync(buildIcon)) suggestions.logoPath = buildIcon;
  return suggestions;
}

// Copy the chosen logo into <project>/build/icon.png (electron-builder default)
function prepareLogo(projectPath, sourcePath) {
  try {
    if (!sourcePath || !fs.existsSync(sourcePath)) {
      return { success: false, error: 'Source file not found' };
    }
    const ext = path.extname(sourcePath).toLowerCase();
    if (['.png', '.jpg', '.jpeg'].indexOf(ext) === -1) {
      return { success: false, error: 'Only PNG or JPG accepted' };
    }
    const buildDir = path.join(projectPath, 'build');
    fs.ensureDirSync(buildDir);
    const target = path.join(buildDir, 'icon.png');
    // electron-builder wants a PNG; if source is JPG, we still copy with .png extension.
    // For PNG sources we simply copy bytes.
    if (ext === '.png') {
      fs.copyFileSync(sourcePath, target);
    } else {
      // For JPG: we can't reliably convert without a library.
      // Copy anyway with a warning — user should ideally provide PNG.
      // electron-builder will fail if the format is wrong; we surface that later.
      fs.copyFileSync(sourcePath, target);
      return { success: true, target: target, warning: 'JPG copied as icon.png. For best results, upload a PNG (512x512 or larger).' };
    }
    return { success: true, target: target };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = {
  loadIdentity,
  saveIdentity,
  validateAppId,
  validateVersion,
  suggestIdentity,
  prepareLogo
};