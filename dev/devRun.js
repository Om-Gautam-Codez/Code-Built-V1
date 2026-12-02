// dev/devRun.js
// Phase 3: Detect run commands from package.json scripts.
// Save/load user's chosen run command in <project>/.devmode/config.json.

const fs = require('fs');
const path = require('path');

const COMMON_PRIORITY = ['start', 'dev', 'electron', 'desktop', 'serve', 'develop'];

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function detectPackageManager(projectPath) {
  if (fs.existsSync(path.join(projectPath, 'yarn.lock'))) return 'yarn';
  if (fs.existsSync(path.join(projectPath, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(projectPath, 'bun.lockb'))) return 'bun';
  return 'npm';
}

function detectRunCommands(projectPath) {
  if (!projectPath) return { applicable: false, error: 'No path' };
  if (!fs.existsSync(projectPath)) return { applicable: false, error: 'Path not found' };

  const pkgPath = path.join(projectPath, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    return { applicable: false, reason: 'No package.json — run commands not applicable.' };
  }
  const pkg = safeReadJson(pkgPath);
  if (!pkg || !pkg.scripts || Object.keys(pkg.scripts).length === 0) {
    return { applicable: false, reason: 'No scripts defined in package.json.' };
  }

  const pm = detectPackageManager(projectPath);
  const scripts = pkg.scripts;
  const names = Object.keys(scripts);

  const commands = names.map(function (name) {
    return {
      name: name,
      script: scripts[name],
      command: pm + ' run ' + name,
      recommended: COMMON_PRIORITY.indexOf(name) !== -1
    };
  });

  commands.sort(function (a, b) {
    const pa = COMMON_PRIORITY.indexOf(a.name);
    const pb = COMMON_PRIORITY.indexOf(b.name);
    if (pa !== -1 && pb !== -1) return pa - pb;
    if (pa !== -1) return -1;
    if (pb !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  return { applicable: true, packageManager: pm, commands: commands };
}

function configPath(projectPath) {
  return path.join(projectPath, '.devmode', 'config.json');
}

function getSavedRunCommand(projectPath) {
  try {
    const p = configPath(projectPath);
    if (!fs.existsSync(p)) return null;
    const cfg = safeReadJson(p);
    return (cfg && cfg.runCommand) || null;
  } catch (e) { return null; }
}

function saveRunCommand(projectPath, runCommand) {
  try {
    const dir = path.join(projectPath, '.devmode');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    let cfg = {};
    const p = configPath(projectPath);
    if (fs.existsSync(p)) cfg = safeReadJson(p) || {};
    cfg.runCommand = runCommand;
    cfg.updatedAt = new Date().toISOString();
    fs.writeFileSync(p, JSON.stringify(cfg, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// Parse "npm run dev" → { cmd: 'npm', args: ['run', 'dev'] }
// Only accepts the exact "PM run SCRIPT" shape — no arbitrary shell.
function buildRunCommand(commandString) {
  if (!commandString || typeof commandString !== 'string') return null;
  const parts = commandString.trim().split(/\s+/);
  if (parts.length < 3) return null;
  if (parts[1] !== 'run') return null;
  const pm = parts[0];
  if (['npm', 'yarn', 'pnpm', 'bun'].indexOf(pm) === -1) return null;
  const scriptName = parts.slice(2).join(' ');
  return { cmd: pm, args: ['run', scriptName] };
}

module.exports = {
  detectRunCommands,
  getSavedRunCommand,
  saveRunCommand,
  buildRunCommand
};