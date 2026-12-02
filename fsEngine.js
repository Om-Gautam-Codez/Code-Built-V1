const fs = require('fs-extra');
const path = require('path');

// Create entire structure from tree
function createStructure(basePath, nodes) {
  for (const node of nodes) {
    const fullPath = path.join(basePath, node.name);
    if (node.type === 'folder') {
      fs.ensureDirSync(fullPath);
      if (node.children) createStructure(fullPath, node.children);
    } else {
      fs.ensureFileSync(fullPath);
      if (node.content) fs.writeFileSync(fullPath, node.content, 'utf8');
    }
  }
}

// Load structure from disk into tree
function loadStructureFromDisk(basePath) {
  const entries = fs.readdirSync(basePath, { withFileTypes: true });
  const tree = [];
  for (const entry of entries) {
    const fullPath = path.join(basePath, entry.name);
    if (entry.isDirectory()) {
      const children = loadStructureFromDisk(fullPath);
      tree.push({ name: entry.name, type: 'folder', children });
    } else if (entry.isFile()) {
      const content = fs.readFileSync(fullPath, 'utf8');
      tree.push({ name: entry.name, type: 'file', content });
    }
  }
  return tree;
}

// Apply changes: compare oldTree and newTree, update filesystem
// This is a simplified version that recreates the entire structure after clearing? 
// To preserve unchanged files, we should do a proper diff. For MVP, we'll just delete everything and recreate.
// But that would destroy contents not represented in newTree? Since we have oldTree, we can compare.
// We'll implement a basic recursive diff that creates/deletes/updates as needed.
function applyChanges(basePath, oldTree, newTree) {
  // Flatten old and new into maps for easier comparison
  const oldMap = flattenTree(oldTree, '');
  const newMap = flattenTree(newTree, '');

  // Delete files/folders that are in old but not in new
  for (const relPath in oldMap) {
    if (!(relPath in newMap)) {
      const fullPath = path.join(basePath, relPath);
      fs.removeSync(fullPath);
    }
  }

  // Create/update files/folders from new
  for (const relPath in newMap) {
    const newNode = newMap[relPath];
    const fullPath = path.join(basePath, relPath);
    if (newNode.type === 'folder') {
      fs.ensureDirSync(fullPath);
    } else {
      fs.ensureFileSync(fullPath);
      fs.writeFileSync(fullPath, newNode.content || '', 'utf8');
    }
  }
}

// Helper: flatten tree to object with relative path as key
function flattenTree(nodes, prefix = '') {
  const map = {};
  for (const node of nodes) {
    const relPath = prefix ? `${prefix}/${node.name}` : node.name;
    map[relPath] = node;
    if (node.type === 'folder' && node.children) {
      Object.assign(map, flattenTree(node.children, relPath));
    }
  }
  return map;
}

module.exports = { createStructure, loadStructureFromDisk, applyChanges };
