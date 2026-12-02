// dev/devServices.js
// Phase 4: Service definitions per project. Save/load in <project>/.devmode/services.json.
// Read-only on require. No command execution here.

const fs = require('fs');
const path = require('path');

function configPath(projectPath) {
  return path.join(projectPath, '.devmode', 'services.json');
}

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function makeId() {
  return 'svc-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
}

function sanitizeService(input) {
  if (!input || typeof input !== 'object') return null;
  return {
    id: String(input.id || makeId()).slice(0, 100),
    name: String(input.name || '').trim().slice(0, 100),
    startCommand: String(input.startCommand || '').trim().slice(0, 500),
    stopCommand: String(input.stopCommand || '').trim().slice(0, 500),
    restartCommand: String(input.restartCommand || '').trim().slice(0, 500),
    statusCommand: String(input.statusCommand || '').trim().slice(0, 500),
    workingDirectory: String(input.workingDirectory || '').trim().slice(0, 500)
  };
}

function loadServices(projectPath) {
  try {
    if (!projectPath) return { services: [] };
    const p = configPath(projectPath);
    if (!fs.existsSync(p)) return { services: [] };
    const data = safeReadJson(p);
    if (!data || !Array.isArray(data.services)) return { services: [] };
    const services = data.services
      .map(sanitizeService)
      .filter(function (s) { return s && s.name; });
    return { services: services };
  } catch (err) {
    return { services: [], error: err.message };
  }
}

function saveServices(projectPath, services) {
  try {
    if (!projectPath) return { success: false, error: 'No project path' };
    const dir = path.join(projectPath, '.devmode');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const sanitized = (services || []).map(sanitizeService).filter(function (s) { return s && s.name; });
    fs.writeFileSync(configPath(projectPath), JSON.stringify({ services: sanitized }, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

// Auto-detect suggestions from project files (no command execution).
function detectSuggestedServices(projectPath) {
  const suggestions = [];
  if (!projectPath || !fs.existsSync(projectPath)) return suggestions;

  let readDir = [];
  try { readDir = fs.readdirSync(projectPath); } catch (e) {}
  const lower = readDir.map(function (n) { return String(n).toLowerCase(); });
  function has(name) { return lower.indexOf(name.toLowerCase()) !== -1; }

  if (has('docker-compose.yml') || has('docker-compose.yaml')) {
    suggestions.push({
      name: 'Docker Compose',
      startCommand: 'docker-compose up -d',
      stopCommand: 'docker-compose down',
      restartCommand: 'docker-compose restart',
      statusCommand: 'docker-compose ps'
    });
  }

  if (has('.env')) {
    try {
      const envText = fs.readFileSync(path.join(projectPath, '.env'), 'utf8');
      if (/mysql|mariadb/i.test(envText)) {
        suggestions.push({
          name: 'MySQL',
          startCommand: 'net start MySQL80',
          stopCommand: 'net stop MySQL80',
          restartCommand: '',
          statusCommand: 'sc query MySQL80 | findstr RUNNING'
        });
      }
      if (/postgres/i.test(envText)) {
        suggestions.push({
          name: 'PostgreSQL',
          startCommand: 'net start postgresql-x64-15',
          stopCommand: 'net stop postgresql-x64-15',
          restartCommand: '',
          statusCommand: 'pg_isready'
        });
      }
      if (/mongo/i.test(envText)) {
        suggestions.push({
          name: 'MongoDB',
          startCommand: 'net start MongoDB',
          stopCommand: 'net stop MongoDB',
          restartCommand: '',
          statusCommand: 'sc query MongoDB | findstr RUNNING'
        });
      }
    } catch (e) {}
  }

  return suggestions;
}

module.exports = {
  loadServices,
  saveServices,
  sanitizeService,
  detectSuggestedServices,
  makeId
};