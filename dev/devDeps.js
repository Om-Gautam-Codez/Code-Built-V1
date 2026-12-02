// dev/devDeps.js
// Phase 2: Dependency detection (read-only).
// NO side effects on require. NO command execution here — spawn happens in main.js.

const fs = require('fs');
const path = require('path');

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function detectPackageManager(projectPath) {
  if (fs.existsSync(path.join(projectPath, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(projectPath, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(projectPath, 'bun.lockb'))) return 'bun';
  if (fs.existsSync(path.join(projectPath, 'package-lock.json'))) return 'npm';
  return 'npm'; // default
}

function checkDependencies(projectPath) {
  if (!projectPath) return { applicable: false, error: 'No path provided' };
  if (!fs.existsSync(projectPath)) return { applicable: false, error: 'Path does not exist' };

  const pkgPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return { applicable: false, reason: 'No package.json — dependencies not applicable for this project.' };
  }

  const pkg = safeReadJson(pkgPath);
  if (!pkg) {
    return { applicable: false, error: 'package.json could not be parsed.' };
  }

  const deps = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {});
  const names = Object.keys(deps).sort();

  const packageManager = detectPackageManager(projectPath);
  const nodeModulesPath = path.join(projectPath, 'node_modules');
  const hasNodeModules = fs.existsSync(nodeModulesPath);

  const installed = [];
  const missing = [];

  if (!hasNodeModules) {
    names.forEach(function (n) { missing.push(n); });
  } else {
    names.forEach(function (n) {
      // Handle scoped packages: @scope/pkg → node_modules/@scope/pkg
      const p = path.join(nodeModulesPath, n, 'package.json');
      if (fs.existsSync(p)) installed.push(n);
      else missing.push(n);
    });
  }

  return {
    applicable: true,
    packageManager: packageManager,
    total: names.length,
    installed: installed,
    missing: missing,
    hasNodeModules: hasNodeModules
  };
}

function buildInstallCommand(packageManager) {
  const pm = packageManager || 'npm';
  // All package managers support plain "install" to sync node_modules from the lock/manifest.
  return { cmd: pm, args: ['install'] };
}

module.exports = { checkDependencies, buildInstallCommand };