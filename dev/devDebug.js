// dev/devDebug.js
// Phase 6: Debug Center — issues storage (technical + behavioral).

const fs = require('fs');
const path = require('path');

function issuesPath(projectPath) {
  return path.join(projectPath, '.devmode', 'issues.json');
}

function safeReadJson(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; }
}

function makeId() {
  return 'issue-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
}

function loadIssues(projectPath) {
  try {
    const p = issuesPath(projectPath);
    if (!fs.existsSync(p)) return [];
    const data = safeReadJson(p);
    return Array.isArray(data) ? data : [];
  } catch (e) { return []; }
}

function saveIssues(projectPath, issues) {
  try {
    const dir = path.join(projectPath, '.devmode');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(issuesPath(projectPath), JSON.stringify(issues, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

function createOrUpdateTechnicalIssue(projectPath, payload) {
  const issues = loadIssues(projectPath);
  const checkId = payload.checkId || 'unknown';
  const now = new Date().toISOString();

  // Dedupe: same checkId still open/in-progress? Update output instead of new issue.
  const existing = issues.find(function (i) {
    return i.type === 'technical' &&
      i.checkId === checkId &&
      i.source === 'verify' &&
      i.status !== 'closed' &&
      i.status !== 'verified';
  });

  if (existing) {
    existing.output = payload.output || existing.output;
    existing.code = payload.code;
    existing.updatedAt = now;
    existing.occurrences = (existing.occurrences || 1) + 1;
    saveIssues(projectPath, issues);
    return { success: true, issue: existing, updated: true };
  }

  const issue = {
    id: makeId(),
    type: 'technical',
    title: payload.title || ('Failed: ' + checkId),
    status: 'open',
    source: payload.source || 'verify',
    checkId: checkId,
    command: payload.command || '',
    output: payload.output || '',
    code: payload.code,
    file: payload.file || '',
    line: payload.line || null,
    occurrences: 1,
    createdAt: now,
    updatedAt: now
  };
  issues.push(issue);
  saveIssues(projectPath, issues);
  return { success: true, issue: issue, created: true };
}

function createBehavioralIssue(projectPath, payload) {
  const issues = loadIssues(projectPath);
  const now = new Date().toISOString();
  const issue = {
    id: makeId(),
    type: 'behavioral',
    title: payload.title || 'Untitled issue',
    status: 'open',
    source: 'manual',
    expected: payload.expected || '',
    actual: payload.actual || '',
    steps: payload.steps || '',
    notes: payload.notes || '',
    file: payload.file || '',
    line: payload.line || null,
    createdAt: now,
    updatedAt: now
  };
  issues.push(issue);
  saveIssues(projectPath, issues);
  return { success: true, issue: issue };
}

function createTechnicalManualIssue(projectPath, payload) {
  const issues = loadIssues(projectPath);
  const now = new Date().toISOString();
  const issue = {
    id: makeId(),
    type: 'technical',
    title: payload.title || 'Manual technical issue',
    status: 'open',
    source: 'manual',
    checkId: null,
    command: payload.command || '',
    output: payload.output || '',
    code: null,
    file: payload.file || '',
    line: payload.line || null,
    occurrences: 1,
    createdAt: now,
    updatedAt: now
  };
  issues.push(issue);
  saveIssues(projectPath, issues);
  return { success: true, issue: issue };
}

function updateIssueStatus(projectPath, issueId, newStatus) {
  const issues = loadIssues(projectPath);
  const issue = issues.find(function (i) { return i.id === issueId; });
  if (!issue) return { success: false, error: 'Issue not found' };
  issue.status = newStatus;
  issue.updatedAt = new Date().toISOString();
  saveIssues(projectPath, issues);
  return { success: true, issue: issue };
}

function deleteIssue(projectPath, issueId) {
  const issues = loadIssues(projectPath);
  saveIssues(projectPath, issues.filter(function (i) { return i.id !== issueId; }));
  return { success: true };
}

function clearIssues(projectPath, filter) {
  let issues = loadIssues(projectPath);
  if (filter === 'all') issues = [];
  else if (filter === 'closed') issues = issues.filter(function (i) { return i.status !== 'closed'; });
  else if (filter === 'resolved') issues = issues.filter(function (i) { return i.status !== 'closed' && i.status !== 'verified'; });
  saveIssues(projectPath, issues);
  return { success: true };
}

function buildAiReport(projectPath, issueId) {
  const issues = loadIssues(projectPath);
  const issue = issues.find(function (i) { return i.id === issueId; });
  if (!issue) return { success: false, error: 'Issue not found' };

  const lines = [];
  lines.push('=== ' + (issue.type === 'technical' ? 'TECHNICAL ERROR' : 'BEHAVIORAL ISSUE') + ' ===');
  lines.push('');
  lines.push('Title: ' + issue.title);
  if (issue.file) lines.push('File: ' + issue.file + (issue.line ? ':' + issue.line : ''));
  if (issue.checkId) lines.push('Check: ' + issue.checkId);
  if (issue.command) lines.push('Command: ' + issue.command);
  lines.push('');

  if (issue.type === 'technical') {
    lines.push('--- OUTPUT (raw) ---');
    lines.push(issue.output || '(no output)');
    lines.push('');
    if (issue.code !== undefined && issue.code !== null) lines.push('Exit code: ' + issue.code);
  } else {
    lines.push('--- EXPECTED ---');
    lines.push(issue.expected || '(not specified)');
    lines.push('');
    lines.push('--- ACTUAL ---');
    lines.push(issue.actual || '(not specified)');
    lines.push('');
    lines.push('--- STEPS TO REPRODUCE ---');
    lines.push(issue.steps || '(not specified)');
    lines.push('');
    if (issue.notes) { lines.push('--- NOTES ---'); lines.push(issue.notes); }
  }

  lines.push('');
  lines.push('=== END REPORT ===');
  return { success: true, report: lines.join('\n') };
}

module.exports = {
  loadIssues,
  createOrUpdateTechnicalIssue,
  createBehavioralIssue,
  createTechnicalManualIssue,
  updateIssueStatus,
  deleteIssue,
  clearIssues,
  buildAiReport
};