// dev/devVerify.js
// Phase 5: Detect + persist verification checks.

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

function hasBin(projectPath, binName) {
  const p = path.join(projectPath, 'node_modules', '.bin', binName);
  if (process.platform === 'win32') {
    return fs.existsSync(p + '.cmd') || fs.existsSync(p) || fs.existsSync(p + '.ps1');
  }
  return fs.existsSync(p);
}

function hasEslintConfig(projectPath) {
  const names = ['.eslintrc', '.eslintrc.json', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.yml', '.eslintrc.yaml', 'eslint.config.js', 'eslint.config.cjs', 'eslint.config.mjs'];
  return names.some(function (n) { return fs.existsSync(path.join(projectPath, n)); });
}

const PATTERNS = {
  typecheck: [/^typecheck$/i, /^type-check$/i, /^tsc$/i, /^ts:check$/i, /^check-types$/i, /^typecheck:ci$/i],
  lint:      [/^lint$/i, /^eslint$/i, /^lint:ci$/i, /^lint:check$/i],
  build:     [/^build$/i, /^build:prod$/i, /^compile$/i, /^bundle$/i],
  test:      [/^test$/i, /^test:unit$/i, /^test:ci$/i, /^unit$/i, /^spec$/i, /^tests$/i]
};

function scriptMatches(name, key) {
  return PATTERNS[key].some(function (re) { return re.test(name); });
}

function detectVerifyChecks(projectPath) {
  if (!projectPath) return { applicable: false, error: 'No path' };
  if (!fs.existsSync(projectPath)) return { applicable: false, error: 'Path not found' };

  const pkgPath = path.join(projectPath, 'package.json');
  const hasPkg = fs.existsSync(pkgPath);
  const pkg = hasPkg ? safeReadJson(pkgPath) : null;
  const scripts = (pkg && pkg.scripts) || {};
  const pm = detectPackageManager(projectPath);

  const checks = [];
  const seenIds = {};

  function addCheck(id, label, command, scriptName, source) {
    if (seenIds[id]) return;
    seenIds[id] = true;
    checks.push({ id, label, command, scriptName: scriptName || null, source });
  }

  // Prefer detected scripts
  Object.keys(scripts).forEach(function (name) {
    if (scriptMatches(name, 'typecheck')) addCheck('typecheck', 'Typecheck', pm + ' run ' + name, name, 'script');
    if (scriptMatches(name, 'lint'))      addCheck('lint',      'Lint',      pm + ' run ' + name, name, 'script');
    if (scriptMatches(name, 'build'))     addCheck('build',     'Build',     pm + ' run ' + name, name, 'script');
    if (scriptMatches(name, 'test'))      addCheck('test',      'Tests',     pm + ' run ' + name, name, 'script');
  });

  // Fallbacks based on installed binaries
  if (!seenIds.typecheck && fs.existsSync(path.join(projectPath, 'tsconfig.json')) && hasBin(projectPath, 'tsc')) {
    addCheck('typecheck', 'Typecheck (tsc --noEmit)', 'npx tsc --noEmit', null, 'binary');
  }
  if (!seenIds.lint && hasEslintConfig(projectPath) && hasBin(projectPath, 'eslint')) {
    addCheck('lint', 'Lint (eslint .)', 'npx eslint .', null, 'binary');
  }

  if (checks.length === 0) {
    return {
      applicable: false,
      packageManager: pm,
      reason: 'No verification scripts or binaries detected (typecheck/lint/build/test).',
      checks: []
    };
  }

  return { applicable: true, packageManager: pm, checks: checks };
}

function resultsPath(projectPath) {
  return path.join(projectPath, '.devmode', 'verify-results.json');
}

function loadVerifyResults(projectPath) {
  try {
    const p = resultsPath(projectPath);
    if (!fs.existsSync(p)) return {};
    const data = safeReadJson(p);
    return (data && typeof data === 'object') ? data : {};
  } catch (e) { return {}; }
}

function saveVerifyResult(projectPath, checkId, result) {
  try {
    const dir = path.join(projectPath, '.devmode');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const data = loadVerifyResults(projectPath);
    data[checkId] = result;
    fs.writeFileSync(resultsPath(projectPath), JSON.stringify(data, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function clearVerifyResults(projectPath) {
  try {
    const p = resultsPath(projectPath);
    if (fs.existsSync(p)) fs.unlinkSync(p);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = {
  detectVerifyChecks,
  loadVerifyResults,
  saveVerifyResult,
  clearVerifyResults
};