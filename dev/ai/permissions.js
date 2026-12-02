// dev/ai/permissions.js
const path = require('path');
const fs = require('fs-extra');

// Central Permission Policy
function authorizeTool(toolName, args, projectPath, userAllowedWrite, userAllowedExecute) {
  // 1. Read-only tools hamesha allowed hain
  const readTools = ['list_files', 'read_file', 'search_code', 'git_status', 'git_diff'];
  if (readTools.includes(toolName)) return { allowed: true };

  // 2. Project File Modifications (Require allowWrite)
  const writeTools = ['create_file', 'patch_file', 'git_commit'];
  if (writeTools.includes(toolName)) {
    if (!userAllowedWrite) {
      return { allowed: false, reason: 'Permission denied. User has not enabled "Allow AI to modify files".' };
    }
    return { allowed: true };
  }

  // 3. Process Execution / Commands (Require allowExecute)
  const execTools = ['run_project', 'verify_code', 'browser_screenshot'];
  if (execTools.includes(toolName)) {
    if (!userAllowedExecute) {
      return { allowed: false, reason: 'Permission denied. User has not enabled "Allow AI to execute commands".' };
    }
    return { allowed: true };
  }

  return { allowed: false, reason: 'Unknown tool category.' };
}

// Project boundary validation (Path Traversal Check)
function validatePath(projectPath, relativePath) {
  if (!relativePath) return false;
  const fullPath = path.resolve(projectPath, relativePath);
  const normalizedProject = path.resolve(projectPath);
  
  if (!fullPath.startsWith(normalizedProject + path.sep) && fullPath !== normalizedProject) {
    return false;
  }
  return true;
}

module.exports = { authorizeTool, validatePath };