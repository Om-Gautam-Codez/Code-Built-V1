// dev/devSetup.js
// Phase 1: Read-only project detection.
// NO file creation, NO modification, NO deletion, NO command execution,
// NO dependency installation, NO child_process.

const fs = require('fs');
const path = require('path');

function existsSync(p) {
  try { return fs.existsSync(p); } catch (e) { return false; }
}

function safeReadJson(p) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return null;
  }
}

function safeReadDir(p) {
  try { return fs.readdirSync(p); } catch (e) { return []; }
}

function detectIndicators(projectPath) {
  const readDir = safeReadDir(projectPath);
  const lower = readDir.map(function (n) { return n.toLowerCase(); });
  function has(name) { return lower.indexOf(name.toLowerCase()) !== -1; }
  function hasPrefix(prefix) {
    return lower.some(function (n) { return n.indexOf(prefix) === 0; });
  }

  const ind = {};
  ind.packageJson    = has('package.json');
  ind.packageLock    = has('package-lock.json');
  ind.yarnLock       = has('yarn.lock');
  ind.pnpmLock       = has('pnpm-lock.yaml');
  ind.git            = has('.git');
  ind.requirementsTxt = has('requirements.txt');
  ind.pyprojectToml  = has('pyproject.toml');
  ind.pipfile        = has('Pipfile');
  ind.cargoToml      = has('Cargo.toml');
  ind.goMod          = has('go.mod');
  ind.pomXml         = has('pom.xml');
  ind.buildGradle    = has('build.gradle');
  ind.composerJson   = has('composer.json');
  ind.dockerfile     = has('Dockerfile');
  ind.dockerCompose  = has('docker-compose.yml') || has('docker-compose.yaml');
  ind.envFile        = has('.env');
  ind.viteConfig     = hasPrefix('vite.config.');
  ind.nextConfig     = hasPrefix('next.config.');
  ind.angularJson    = has('angular.json');
  ind.tailwindConfig = hasPrefix('tailwind.config.');
  ind.dotnetSolution = lower.some(function (n) {
    return n.endsWith('.sln') || n.endsWith('.csproj');
  });

  ind.electron = false;
  ind.electronBuilder = false;
  if (ind.packageJson) {
    const pkg = safeReadJson(path.join(projectPath, 'package.json'));
    if (pkg) {
      const deps = Object.assign({}, pkg.dependencies || {}, pkg.devDependencies || {});
      ind.electron = !!deps.electron;
      ind.electronBuilder = !!deps['electron-builder'] || !!deps['electron-forge'];
    }
  }
  return ind;
}

function detectTypes(ind) {
  const types = [];
  if (ind.electron) {
    types.push({ id: 'electron', label: 'Electron Desktop App', confidence: 'high' });
    types.push({ id: 'node', label: 'Node.js', confidence: 'high' });
  } else if (ind.packageJson) {
    types.push({ id: 'node', label: 'Node.js / JavaScript project', confidence: 'high' });
  }
  if (ind.viteConfig)      types.push({ id: 'vite', label: 'Vite build tool', confidence: 'medium' });
  if (ind.nextConfig)      types.push({ id: 'nextjs', label: 'Next.js', confidence: 'medium' });
  if (ind.angularJson)     types.push({ id: 'angular', label: 'Angular', confidence: 'medium' });
  if (ind.tailwindConfig)  types.push({ id: 'tailwind', label: 'Tailwind CSS', confidence: 'medium' });
  if (ind.requirementsTxt || ind.pyprojectToml || ind.pipfile) {
    types.push({ id: 'python', label: 'Python project', confidence: 'high' });
  }
  if (ind.cargoToml)   types.push({ id: 'rust', label: 'Rust (Cargo)', confidence: 'high' });
  if (ind.goMod)       types.push({ id: 'go', label: 'Go module', confidence: 'high' });
  if (ind.pomXml)      types.push({ id: 'java-maven', label: 'Java (Maven)', confidence: 'high' });
  if (ind.buildGradle) types.push({ id: 'java-gradle', label: 'Java / Kotlin (Gradle)', confidence: 'high' });
  if (ind.composerJson) types.push({ id: 'php', label: 'PHP (Composer)', confidence: 'high' });
  if (ind.dotnetSolution) types.push({ id: 'dotnet', label: '.NET project', confidence: 'high' });
  if (ind.dockerCompose) types.push({ id: 'docker', label: 'Docker Compose', confidence: 'medium' });
  if (ind.git)         types.push({ id: 'git', label: 'Git repository', confidence: 'high' });

  if (types.length === 0) {
    types.push({ id: 'unknown', label: 'Unknown / generic project', confidence: 'low' });
  }
  return types;
}

function buildSetup(ind) {
  var runtime;
  if (ind.electron)          runtime = { label: 'Node.js', status: 'detected', detail: 'Electron app detected' };
  else if (ind.packageJson)  runtime = { label: 'Node.js', status: 'detected', detail: 'package.json found' };
  else if (ind.requirementsTxt || ind.pyprojectToml || ind.pipfile)
                             runtime = { label: 'Python', status: 'detected', detail: 'Python config found' };
  else if (ind.cargoToml)    runtime = { label: 'Rust', status: 'detected', detail: 'Cargo.toml found' };
  else if (ind.goMod)        runtime = { label: 'Go', status: 'detected', detail: 'go.mod found' };
  else if (ind.pomXml || ind.buildGradle)
                             runtime = { label: 'Java', status: 'detected', detail: 'Java build file found' };
  else if (ind.dotnetSolution)
                             runtime = { label: '.NET', status: 'detected', detail: 'Solution / project file found' };
  else                       runtime = { label: 'Runtime', status: 'unknown', detail: 'Not detected' };

  var pm;
  if (ind.yarnLock)          pm = { label: 'Yarn', status: 'detected', detail: 'yarn.lock found' };
  else if (ind.pnpmLock)     pm = { label: 'pnpm', status: 'detected', detail: 'pnpm-lock.yaml found' };
  else if (ind.packageLock)  pm = { label: 'npm', status: 'detected', detail: 'package-lock.json found' };
  else if (ind.packageJson)  pm = { label: 'npm (assumed)', status: 'detected', detail: 'package.json without lock file' };
  else if (ind.requirementsTxt || ind.pyprojectToml)
                             pm = { label: 'pip', status: 'detected', detail: 'Python package config' };
  else if (ind.cargoToml)    pm = { label: 'Cargo', status: 'detected', detail: 'Cargo.toml' };
  else if (ind.composerJson) pm = { label: 'Composer', status: 'detected', detail: 'composer.json' };
  else                       pm = { label: 'Package Manager', status: 'unknown', detail: 'Not detected' };

  var deps = { label: 'Dependencies', status: 'unknown', detail: 'Will be checked in Phase 2' };

  var config;
  if (ind.packageJson)       config = { label: 'Configuration', status: 'detected', detail: 'package.json found' };
  else if (ind.pyprojectToml) config = { label: 'Configuration', status: 'detected', detail: 'pyproject.toml found' };
  else if (ind.cargoToml)    config = { label: 'Configuration', status: 'detected', detail: 'Cargo.toml found' };
  else                       config = { label: 'Configuration', status: 'unknown', detail: 'No known config file' };

  var services;
  if (ind.dockerCompose)     services = { label: 'Services', status: 'detected', detail: 'Docker Compose present (not managed yet)' };
  else                       services = { label: 'Services', status: 'none', detail: 'None detected' };

  return {
    runtime: runtime,
    packageManager: pm,
    dependencies: deps,
    configuration: config,
    services: services
  };
}

function analyzeProject(projectPath) {
  if (!projectPath || typeof projectPath !== 'string') {
    return { exists: false, error: 'No path provided' };
  }
  if (!existsSync(projectPath)) {
    return { path: projectPath, exists: false, error: 'Path does not exist' };
  }
  var stat;
  try { stat = fs.statSync(projectPath); } catch (e) {
    return { path: projectPath, exists: false, error: 'Cannot stat path' };
  }
  if (!stat.isDirectory()) {
    return { path: projectPath, exists: false, error: 'Not a directory' };
  }

  var indicators = detectIndicators(projectPath);
  var types = detectTypes(indicators);
  var setup = buildSetup(indicators);

  return {
    path: projectPath,
    name: path.basename(projectPath),
    exists: true,
    isDirectory: true,
    types: types,
    indicators: indicators,
    setup: setup
  };
}

module.exports = { analyzeProject };