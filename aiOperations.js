const fs = require('fs-extra');
const path = require('path');

async function applyAIOperations(basePath, operations) {
  const results = [];

  for (const op of operations) {
    // Skip anything not explicitly 'ready'
    if (op.status && op.status !== 'ready') {
      results.push({
        type: op.type, path: op.path || op.from,
        success: false, skipped: true,
        reason: op.reason || op.status
      });
      continue;
    }

    try {
      switch (op.type) {
        case 'CREATE_FILE':
        case 'REPLACE_FILE': {
          const fullPath = path.join(basePath, op.path);
          await fs.ensureDir(path.dirname(fullPath));
          await fs.writeFile(fullPath, op.code || '', 'utf8');
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'PATCH_FILE': {
          const fullPath = path.join(basePath, op.path);
          if (!fs.existsSync(fullPath)) throw new Error('File does not exist');
          const content = await fs.readFile(fullPath, 'utf8');
          const idx = content.indexOf(op.target);
          if (idx === -1) throw new Error('Target block not found');
          if (content.indexOf(op.target, idx + 1) !== -1) throw new Error('Target block is not unique');
          const newContent = content.slice(0, idx) + (op.replaceWith || '') + content.slice(idx + op.target.length);
          await fs.writeFile(fullPath, newContent, 'utf8');
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'INSERT_CODE': {
          const fullPath = path.join(basePath, op.path);
          if (!fs.existsSync(fullPath)) throw new Error('File does not exist');
          const content = await fs.readFile(fullPath, 'utf8');
          const idx = content.indexOf(op.anchor);
          if (idx === -1) throw new Error('Anchor not found');
          if (content.indexOf(op.anchor, idx + 1) !== -1) throw new Error('Anchor not unique');
          const position = (op.position || 'AFTER').toUpperCase();
          const insertAt = position === 'BEFORE' ? idx : idx + op.anchor.length;
          const before = content.slice(0, insertAt);
          const after = content.slice(insertAt);
          const newContent = before + '\n' + (op.code || '') + '\n' + after;
          await fs.writeFile(fullPath, newContent, 'utf8');
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'DELETE_BLOCK': {
          const fullPath = path.join(basePath, op.path);
          if (!fs.existsSync(fullPath)) throw new Error('File does not exist');
          const content = await fs.readFile(fullPath, 'utf8');
          const idx = content.indexOf(op.target);
          if (idx === -1) throw new Error('Target block not found');
          if (content.indexOf(op.target, idx + 1) !== -1) throw new Error('Target block is not unique');
          const newContent = content.slice(0, idx) + content.slice(idx + op.target.length);
          await fs.writeFile(fullPath, newContent, 'utf8');
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'DELETE_FILE': {
          const fullPath = path.join(basePath, op.path);
          if (!fs.existsSync(fullPath)) throw new Error('File does not exist');
          await fs.remove(fullPath);
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'RENAME_FILE':
        case 'MOVE_FILE': {
          const fromFull = path.join(basePath, op.from);
          const toFull = path.join(basePath, op.to);
          if (!fs.existsSync(fromFull)) throw new Error('Source not found');
          if (fs.existsSync(toFull)) throw new Error('Destination exists');
          await fs.ensureDir(path.dirname(toFull));
          await fs.move(fromFull, toFull);
          results.push({ type: op.type, path: op.from + ' → ' + op.to, success: true });
          break;
        }

        case 'CREATE_FOLDER': {
          const fullPath = path.join(basePath, op.path);
          await fs.ensureDir(fullPath);
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'DELETE_FOLDER': {
          const fullPath = path.join(basePath, op.path);
          if (!fs.existsSync(fullPath)) throw new Error('Folder does not exist');
          await fs.remove(fullPath);
          results.push({ type: op.type, path: op.path, success: true });
          break;
        }

        case 'RENAME_FOLDER':
        case 'MOVE_FOLDER': {
          const fromFull = path.join(basePath, op.from);
          const toFull = path.join(basePath, op.to);
          if (!fs.existsSync(fromFull)) throw new Error('Source not found');
          if (fs.existsSync(toFull)) throw new Error('Destination exists');
          await fs.ensureDir(path.dirname(toFull));
          await fs.move(fromFull, toFull);
          results.push({ type: op.type, path: op.from + ' → ' + op.to, success: true });
          break;
        }

        default:
          results.push({ type: op.type, path: op.path || op.from, success: false, error: 'Unsupported operation type' });
      }
    } catch (err) {
      results.push({
        type: op.type, path: op.path || op.from,
        success: false, error: err.message
      });
    }
  }

  return results;
}

module.exports = { applyAIOperations };