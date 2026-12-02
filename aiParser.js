const fs = require('fs-extra');
const path = require('path');

const VALID_TYPES = [
  'CREATE_FILE', 'REPLACE_FILE', 'PATCH_FILE', 'INSERT_CODE',
  'DELETE_BLOCK', 'DELETE_FILE', 'RENAME_FILE', 'MOVE_FILE',
  'CREATE_FOLDER', 'DELETE_FOLDER', 'RENAME_FOLDER', 'MOVE_FOLDER'
];

function normalizePathForOS(p) {
  if (!p) return p;
  return p
    .replace(/\\/g, '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '')
    .trim();
}

function parseOperationBlock(block) {
  const op = {
    type: null, path: null, from: null, to: null,
    position: null, code: null, target: null,
    replaceWith: null, anchor: null
  };

  const text = block.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = text.split('\n');

  let currentSection = null;
  let sectionBuffer = [];

  function flushSection() {
    if (currentSection === null) {
      sectionBuffer = [];
      return;
    }
    let content = sectionBuffer.join('\n');
    content = content.replace(/^\n+/, '');
    content = content.replace(/\n+$/, '');
    // Strip markdown fences if present
    content = content.replace(/^```[a-zA-Z0-9+\-#._]*[ \t]*\n/, '');
    content = content.replace(/\n```[ \t]*$/, '');
    if (currentSection === 'code') op.code = content;
    else if (currentSection === 'target') op.target = content;
    else if (currentSection === 'replace_with') op.replaceWith = content;
    else if (currentSection === 'anchor') op.anchor = content;
    sectionBuffer = [];
  }

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Section markers: @@CODE, @@CODE:, @@TARGET, @@REPLACE_WITH, @@ANCHOR
    const sectionMatch = trimmed.match(/^@@(CODE|TARGET|REPLACE_WITH|ANCHOR)(\s*:\s*(.*))?$/i);
    if (sectionMatch) {
      flushSection();
      currentSection = sectionMatch[1].toLowerCase();
      const inlineAfterColon = sectionMatch[3];
      if (inlineAfterColon !== undefined && inlineAfterColon !== '') {
        sectionBuffer.push(inlineAfterColon);
      } else {
        // Skip a single blank line that may follow the marker
        if (i + 1 < lines.length && lines[i + 1].trim() === '') {
          i++;
        }
      }
      continue;
    }

    // Directives: @@TYPE:, @@FILE:, @@FROM:, @@TO:, @@POSITION:
    const directiveMatch = trimmed.match(/^@@([A-Z_]+)[ \t]*:[ \t]*(.*)$/);
    if (directiveMatch) {
      flushSection();
      currentSection = null;
      const key = directiveMatch[1].toUpperCase();
      const val = directiveMatch[2].trim();
      if (key === 'TYPE') op.type = val.toUpperCase();
      else if (key === 'FILE') op.path = normalizePathForOS(val);
      else if (key === 'FROM') op.from = normalizePathForOS(val);
      else if (key === 'TO') op.to = normalizePathForOS(val);
      else if (key === 'POSITION') op.position = val.toUpperCase();
      continue;
    }

    if (currentSection !== null) {
      sectionBuffer.push(rawLine);
    }
  }

  flushSection();
  return op;
}

function parseAllOperations(text) {
  const ops = [];
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split on @@OPERATION
  const parts = normalized.split(/@@OPERATION\s*\n/);

  for (let i = 1; i < parts.length; i++) {
    let content = parts[i];
    const endIdx = content.indexOf('@@END_OPERATION');
    if (endIdx !== -1) {
      content = content.substring(0, endIdx);
    }
    ops.push(parseOperationBlock(content));
  }

  return ops;
}

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0, pos = 0;
  while ((pos = haystack.indexOf(needle, pos)) !== -1) {
    count++;
    pos += needle.length;
  }
  return count;
}

function validatePathSafety(p) {
  if (!p) return { valid: false, error: 'Missing path' };
  const norm = p.replace(/\\/g, '/');
  if (norm.includes('..')) return { valid: false, error: 'Path traversal not allowed' };
  if (/^[a-zA-Z]:/.test(norm)) return { valid: false, error: 'Absolute paths not allowed' };
  if (norm.startsWith('/')) return { valid: false, error: 'Absolute paths not allowed' };
  if (norm.trim() === '') return { valid: false, error: 'Empty path' };
  return { valid: true };
}

function validateOperation(op, index, basePath) {
  op.index = index + 1;
  op.status = 'ready';
  op.reason = '';

  if (!op.type) { op.status = 'failed'; op.reason = 'Missing @@TYPE'; return op; }
  if (!VALID_TYPES.includes(op.type)) {
    op.status = 'failed'; op.reason = 'Unknown operation type: ' + op.type; return op;
  }

  const isRenameMove = ['RENAME_FILE', 'MOVE_FILE', 'RENAME_FOLDER', 'MOVE_FOLDER'].includes(op.type);

  if (isRenameMove) {
    if (!op.from) { op.status = 'failed'; op.reason = 'Missing @@FROM'; return op; }
    if (!op.to) { op.status = 'failed'; op.reason = 'Missing @@TO'; return op; }
    if (!validatePathSafety(op.from).valid) { op.status = 'failed'; op.reason = 'Invalid FROM'; return op; }
    if (!validatePathSafety(op.to).valid) { op.status = 'failed'; op.reason = 'Invalid TO'; return op; }
  } else {
    if (!op.path) { op.status = 'failed'; op.reason = 'Missing @@FILE'; return op; }
    if (!validatePathSafety(op.path).valid) { op.status = 'failed'; op.reason = 'Invalid path'; return op; }
  }

  const fullPath = op.path ? path.join(basePath, op.path) : null;
  const exists = fullPath ? fs.existsSync(fullPath) : false;

  try {
    switch (op.type) {
case 'CREATE_FILE':
  if (op.code === null || op.code === undefined) {
    op.status = 'failed'; op.reason = 'Missing @@CODE section'; break;
  }
  if (exists) {
    try {
      const existing = fs.readFileSync(fullPath, 'utf8');
      if (existing.trim() === '') {
        op.status = 'ready';
      } else {
        op.status = 'needs_review';
        op.reason = 'File already has content — will be replaced.';
      }
    } catch (e) {
      op.status = 'needs_review';
      op.reason = 'File exists — will be replaced.';
    }
  }
  break;

      case 'REPLACE_FILE':
        if (op.code === null || op.code === undefined) {
          op.status = 'failed'; op.reason = 'Missing @@CODE section'; break;
        }
        if (!exists) {
          op.status = 'needs_review';
          op.reason = 'File does not exist — will be created.';
        }
        break;

      case 'PATCH_FILE': {
        if (op.target === null || op.target === undefined) { op.status = 'failed'; op.reason = 'Missing @@TARGET'; break; }
        if (op.replaceWith === null || op.replaceWith === undefined) { op.status = 'failed'; op.reason = 'Missing @@REPLACE_WITH'; break; }
        if (!exists) { op.status = 'failed'; op.reason = 'File does not exist'; break; }
        const content = fs.readFileSync(fullPath, 'utf8');
        const c = countOccurrences(content, op.target);
        if (c === 0) { op.status = 'failed'; op.reason = 'Target block not found'; }
        else if (c > 1) { op.status = 'ambiguous'; op.reason = 'Target found ' + c + ' times'; }
        break;
      }

      case 'INSERT_CODE': {
        if (op.anchor === null || op.anchor === undefined) { op.status = 'failed'; op.reason = 'Missing @@ANCHOR'; break; }
        if (op.code === null || op.code === undefined) { op.status = 'failed'; op.reason = 'Missing @@CODE'; break; }
        if (!exists) { op.status = 'failed'; op.reason = 'File does not exist'; break; }
        const content = fs.readFileSync(fullPath, 'utf8');
        const c = countOccurrences(content, op.anchor);
        if (c === 0) { op.status = 'failed'; op.reason = 'Anchor not found'; }
        else if (c > 1) { op.status = 'ambiguous'; op.reason = 'Anchor found ' + c + ' times'; }
        else { op.position = (op.position || 'AFTER').toUpperCase(); }
        break;
      }

      case 'DELETE_BLOCK': {
        if (op.target === null || op.target === undefined) { op.status = 'failed'; op.reason = 'Missing @@TARGET'; break; }
        if (!exists) { op.status = 'failed'; op.reason = 'File does not exist'; break; }
        const content = fs.readFileSync(fullPath, 'utf8');
        const c = countOccurrences(content, op.target);
        if (c === 0) { op.status = 'failed'; op.reason = 'Target block not found'; }
        else if (c > 1) { op.status = 'ambiguous'; op.reason = 'Target found ' + c + ' times'; }
        break;
      }

      case 'DELETE_FILE':
        if (!exists) { op.status = 'failed'; op.reason = 'File does not exist'; break; }
        op.requiresConfirmation = true;
        break;

      case 'DELETE_FOLDER':
        if (!exists) { op.status = 'failed'; op.reason = 'Folder does not exist'; break; }
        op.requiresConfirmation = true;
        break;

      case 'CREATE_FOLDER':
        if (exists) {
          op.status = 'needs_review';
          op.reason = 'Folder already exists.';
        }
        break;

      case 'RENAME_FILE':
      case 'MOVE_FILE':
      case 'RENAME_FOLDER':
      case 'MOVE_FOLDER': {
        const fromFull = path.join(basePath, op.from);
        const toFull = path.join(basePath, op.to);
        if (!fs.existsSync(fromFull)) { op.status = 'failed'; op.reason = 'Source not found'; break; }
        if (fs.existsSync(toFull)) { op.status = 'failed'; op.reason = 'Destination exists'; break; }
        break;
      }
    }
  } catch (err) {
    op.status = 'failed';
    op.reason = 'Validation error: ' + err.message;
  }

  return op;
}

function analyzeAIResponse(text, basePath) {
  // Debug logs — open DevTools (Ctrl+Shift+I) → Console to see these
  console.log('[aiParser] input length:', text.length);
  console.log('[aiParser] first 200 chars:', JSON.stringify(text.substring(0, 200)));

  const raw = parseAllOperations(text);
  console.log('[aiParser] raw ops found:', raw.length);
  if (raw.length > 0) {
    console.log('[aiParser] FIRST OP:', JSON.stringify(raw[0], null, 2));
  }

  if (raw.length === 0) {
    return {
      operations: [],
      errors: [{ reason: 'No @@OPERATION ... @@END_OPERATION blocks detected.' }],
      summary: { total: 0, ready: 0, needsReview: 0, failed: 0, ambiguous: 0 }
    };
  }

 const operations = raw.map((op, i) => validateOperation(op, i, basePath));

  const summary = {
    total: operations.length,
    ready: operations.filter(o => o.status === 'ready').length,
    needsReview: operations.filter(o => o.status === 'needs_review').length,
    failed: operations.filter(o => o.status === 'failed').length,
    ambiguous: operations.filter(o => o.status === 'ambiguous').length
  };

  return { operations, errors: [], summary };
}

module.exports = { analyzeAIResponse };