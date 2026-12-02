// dev/ai/context.js
// Phase 3: Codebase Context Engine (Read-only)
const fs = require('fs-extra');
const path = require('path');

const IGNORE_DIRS = ['.git', 'node_modules', 'dist', 'out', 'build', '.devmode', '.snapshots', '.next'];
const BINARY_EXTS = ['.png', '.jpg', '.jpeg', '.gif', '.ico', '.exe', '.dll', '.zip', '.pdf', '.db', '.sqlite', '.mp3', '.mp4'];
const MAX_FILE_SIZE = 1024 * 1024; // 1 MB limit for reading a single file

function validatePath(projectPath, relativePath) {
  const fullPath = path.resolve(projectPath, relativePath);
  const normalizedProject = path.resolve(projectPath);
  if (!fullPath.startsWith(normalizedProject)) {
    throw new Error('Security: Path traversal detected');
  }
  return fullPath;
}

// 1. Get file tree (limited depth)
function getFileTree(projectPath, relativePath = '', depth = 2) {
  const targetDir = validatePath(projectPath, relativePath);
  if (!fs.existsSync(targetDir)) throw new Error('Directory not found');
  
  const result = [];
  const entries = fs.readdirSync(targetDir, { withFileTypes: true });
  
  for (const entry of entries) {
    if (IGNORE_DIRS.includes(entry.name)) continue;
    const isDir = entry.isDirectory();
    const ext = path.extname(entry.name).toLowerCase();
    
    if (!isDir && BINARY_EXTS.includes(ext)) continue; // Skip binaries
    
    result.push({
      name: entry.name,
      path: path.join(relativePath, entry.name).replace(/\\/g, '/'),
      type: isDir ? 'dir' : 'file',
      children: (isDir && depth > 1) ? getFileTree(projectPath, path.join(relativePath, entry.name), depth - 1) : undefined
    });
  }
  return result;
}

// 2. Read specific file
function readFile(projectPath, relativePath) {
  const fullPath = validatePath(projectPath, relativePath);
  if (!fs.existsSync(fullPath)) throw new Error('File not found');
  
  const stat = fs.statSync(fullPath);
  if (stat.isDirectory()) throw new Error('Path is a directory');
  if (stat.size > MAX_FILE_SIZE) throw new Error('File is too large (> 1MB)');
  
  return fs.readFileSync(fullPath, 'utf8');
}

// 3. Search text inside project files
function searchInFiles(projectPath, query, maxResults = 5) {
  if (!query || query.length < 2) return [];
  
  const results = [];
  function walk(dir, relDir) {
    if (results.length >= maxResults) return;
    
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      if (IGNORE_DIRS.includes(entry.name)) continue;
      
      const fullPath = path.join(dir, entry.name);
      const relPath = path.join(relDir, entry.name).replace(/\\/g, '/');
      
      if (entry.isDirectory()) {
        walk(fullPath, relPath);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (BINARY_EXTS.includes(ext)) continue;
        
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size > MAX_FILE_SIZE) continue;
          
          const content = fs.readFileSync(fullPath, 'utf8');
          const idx = content.indexOf(query); // Simple case-sensitive search
          if (idx !== -1) {
            // Get snippet
            const start = Math.max(0, idx - 40);
            const end = Math.min(content.length, idx + query.length + 40);
            const snippet = content.substring(start, end).replace(/\n/g, ' ');
            
            results.push({
              file: relPath,
              snippet: '...' + snippet + '...',
              matchLine: content.substring(0, idx).split('\n').length
            });
          }
        } catch (e) { /* ignore unreadable files */ }
      }
    }
  }
  
  walk(projectPath, '');
  return results;
}

module.exports = {
  getFileTree,
  readFile,
  searchInFiles
};