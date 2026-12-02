// dev/ai/tools.js
// Phase 4: Tool Registry and Executor
const { getFileTree, readFile, searchInFiles } = require('./context');
const { applyAIOperations } = require('../../aiOperations');
const { createDevSnapshot } = require('../devSnapshots');
const { detectRunCommands, buildRunCommand } = require('../devRun');
const { detectVerifyChecks } = require('../devVerify');
const { spawn } = require('child_process');
const { captureWebsite } = require('./browser');

// 1. Tool Definitions (OpenAI standard format)
// This is sent to the AI so it knows what it can do.
const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "list_files",
      description: "List files and directories in the project. Use this to understand the folder structure.",
      parameters: {
        type: "object",
        properties: {
          relativePath: {
            type: "string",
            description: "The relative path to list. Use empty string for the root directory."
          },
          depth: {
            type: "integer",
            description: "How deep to go into subfolders. Default is 2.",
            default: 2
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "read_file",
      description: "Read the exact text content of a specific file.",
      parameters: {
        type: "object",
        properties: {
          relativePath: {
            type: "string",
            description: "The relative path of the file to read (e.g., 'src/App.tsx' or 'package.json')."
          }
        },
        required: ["relativePath"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "search_code",
      description: "Search for a specific word or phrase inside all project code files.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The exact text to search for (case-sensitive)."
          }
        },
        required: ["query"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "create_file",
      description: "Create a new file or completely overwrite an existing file with new content.",
      parameters: {
        type: "object",
        properties: {
          relativePath: { type: "string", description: "The file path (e.g., 'src/utils.js')." },
          content: { type: "string", description: "The exact code/text to write into the file." }
        },
        required: ["relativePath", "content"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "patch_file",
      description: "Modify an existing file by replacing an exact text block. Use this for surgical changes instead of rewriting the whole file.",
      parameters: {
        type: "object",
        properties: {
          relativePath: { type: "string", description: "The file path (e.g., 'src/App.jsx')." },
          target: { type: "string", description: "The EXACT existing code to be replaced. Must match whitespace precisely." },
          replaceWith: { type: "string", description: "The new code that will take its place." }
        },
        required: ["relativePath", "target", "replaceWith"]
      }
    }
  }  ,{
    type: "function",
    function: {
      name: "run_project",
      description: "Run the project's development server or build command to test if it works. Returns console output and errors.",
      parameters: {
        type: "object",
        properties: {
          commandName: { type: "string", description: "The script to run, e.g., 'dev', 'start', 'build'." }
        },
        required: ["commandName"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "verify_code",
      description: "Run verification checks (like typecheck, lint, or build) to find errors in the code.",
      parameters: {
        type: "object",
        properties: {
          checkId: { type: "string", description: "The check to run, e.g., 'typecheck', 'lint', 'build'." }
        },
        required: ["checkId"]
      }
    }
  }  ,{
    type: "function",
    function: {
      name: "browser_screenshot",
      description: "Open a URL in a headless browser, take a screenshot, and return HTML and console errors. Use this to visually verify if a web app rendered correctly.",
      parameters: {
        type: "object",
        properties: {
          url: { type: "string", description: "The local URL to visit (e.g., 'http://localhost:5173')." }
        },
        required: ["url"]
      }
    }
  }  ,{
    type: "function",
    function: {
      name: "git_status",
      description: "Check the current Git status (untracked files, modified files).",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "git_diff",
      description: "See the exact code changes (diff) made to the project files.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "git_commit",
      description: "Stage all changes and commit them with a message. Use this after making verified changes.",
      parameters: {
        type: "object",
        properties: {
          message: { type: "string", description: "The commit message describing the change." }
        },
        required: ["message"]
      }
    }
  }
];


// Helper to run a shell command and capture output
function runCommandHelper(cmd, cwd, timeoutMs = 60000) {
  return new Promise((resolve) => {
    // Ensure we are in the project root
    const child = spawn(cmd, { cwd, shell: true, windowsHide: true });
    let output = '';
    let done = false;
    
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      try { spawn('taskkill', ['/PID', String(child.pid), '/T', '/F']); } catch(e){}
      resolve({ success: false, code: -1, output: output + '\n[Timeout exceeded]', timeout: true });
    }, timeoutMs);

    child.stdout.on('data', d => { output += d.toString(); });
    child.stderr.on('data', d => { output += d.toString(); });
    child.on('close', code => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve({ success: code === 0, code, output });
    });
  });
}

const { authorizeTool } = require('./permissions');

async function executeTool(projectPath, toolCall, allowWrite, allowExecute) {
  const functionName = toolCall.function.name;
  let args = {};
  try {
    args = JSON.parse(toolCall.function.arguments || '{}');
  } catch (e) {
    return { error: 'Failed to parse tool arguments (invalid JSON).' };
  }

  // --- PRIORITY B: Backend Authorization Check ---
  const auth = authorizeTool(functionName, args, projectPath, allowWrite, allowExecute);
  if (!auth.allowed) {
    return { error: auth.reason };
  }

  try {
    switch (functionName) {
      // --- READ TOOLS ---
      case 'list_files':
        return { result: getFileTree(projectPath, args.relativePath || '', args.depth || 2) };
      case 'read_file':
        if (!args.relativePath) return { error: 'Missing relativePath parameter' };
        return { result: readFile(projectPath, args.relativePath) };
      case 'search_code':
        if (!args.query) return { error: 'Missing query parameter' };
        return { result: searchInFiles(projectPath, args.query) };

      // --- WRITE TOOLS ---
            case 'create_file':
      case 'patch_file': {
        if (!allowWrite) {
          return { error: 'Permission denied. Enable file modification.' };
        }
        
        let operation = {};
        if (functionName === 'create_file') {
          operation = { type: 'CREATE_FILE', path: args.relativePath, code: args.content };
        } else if (functionName === 'patch_file') {
          operation = { type: 'PATCH_FILE', path: args.relativePath, target: args.target, replaceWith: args.replaceWith };
        }

        // --- PRIORITY E: SNAPSHOT SAFETY ---
        // 1. Create snapshot
        const snapRes = await createDevSnapshot(projectPath, { type: 'auto', note: 'Before AI modification' });
        
        // 2. If snapshot fails, ABORT file write!
        if (!snapRes || !snapRes.success) {
          return { error: 'CRITICAL: Safety snapshot failed. File modification aborted to protect project. Error: ' + (snapRes ? snapRes.error : 'Unknown') };
        }
        
        const snapId = snapRes.snapshot ? snapRes.snapshot.id : 'unknown';

        // 3. Proceed with write
        const applyResult = await applyAIOperations(projectPath, [operation]);
        
        if (applyResult && applyResult[0] && applyResult[0].success) {
          return { result: `Success. File modified.`, checkpointId: snapId };
        } else {
          return { error: 'Write failed: ' + (applyResult[0] ? applyResult[0].error : 'Unknown error') };
        }
      }

      // --- EXECUTION TOOLS ---
case 'run_project': {
        if (!allowExecute) return { error: 'Permission denied. Enable execution.' };            
        const detected = detectRunCommands(projectPath);
        if (!detected.applicable) return { error: 'No run scripts found in package.json.' };
        
        const targetCmd = detected.commands.find(c => c.name === args.commandName) || detected.commands[0];
        if (!targetCmd) return { error: 'Command not found.' };

        // Priority G: 15s timeout for dev servers so they don't hang forever
        const runRes = await runCommandHelper(targetCmd.command, projectPath, 15000); 
        
        let statusText = runRes.timeout ? 'Timed out (Server is likely running in background)' : `Exited with code ${runRes.code}`;
        
        return { 
          result: `Executed: ${targetCmd.command}\nWorking Dir: ${projectPath}\nStatus: ${statusText}\n\nOUTPUT:\n${runRes.output}` 
        };
      }

case 'verify_code': {
        if (!allowExecute) return { error: 'Permission denied. Enable execution.' };      
        const checks = detectVerifyChecks(projectPath);
        if (!checks.applicable) return { error: 'No verify checks found.' };
        
        const targetCheck = checks.checks.find(c => c.id === args.checkId) || checks.checks[0];
        if (!targetCheck) return { error: 'Check not found.' };

        const vRes = await runCommandHelper(targetCheck.command, projectPath, 120000);
        return { 
          result: `Check: ${targetCheck.command}\nPassed: ${vRes.success}\nExit Code: ${vRes.code}\n\nOUTPUT:\n${vRes.output}` 
        };
      }

      // --- BROWSER TOOLS ---
      case 'browser_screenshot': {
        if (!allowExecute) return { error: 'Permission denied. Enable browser access.' };
        if (!args.url) return { error: 'Missing url parameter' };
        
        const browserRes = await captureWebsite(projectPath, args.url);
        if (!browserRes.success) {
          return { error: 'Browser failed: ' + browserRes.error };
        }

        return { 
          result: `Screenshot saved to: ${browserRes.screenshotPath}\n\n` +
                  `CONSOLE LOGS:\n${browserRes.consoleLogs.join('\n') || '(No errors)'}\n\n` +
                  `HTML SNIPPET (First 3000 chars):\n${browserRes.htmlSnippet}`
        };
      }

      // --- GIT TOOLS ---
      case 'git_status': {
        if (!allowWrite) return { error: 'Permission denied. Enable Git access.' };
        const res = await runCommandHelper('git status --short', projectPath, 5000);
        if (!res.output.trim()) return { result: 'Working tree clean. No changes.' };
        return { result: res.output };
      }

      case 'git_diff': {
        if (!allowWrite) return { error: 'Permission denied. Enable Git access.' };
        const res = await runCommandHelper('git diff', projectPath, 5000);
        if (!res.output.trim()) return { result: 'No unstaged changes found.' };
        return { result: res.output };
      }

      case 'git_commit': {
        if (!allowWrite) return { error: 'Permission denied. Enable Git access.' };
        if (!args.message) return { error: 'Missing commit message.' };
        
        await runCommandHelper('git add .', projectPath, 5000);
        
        const safeMsg = args.message.replace(/"/g, '\\"');
        const res = await runCommandHelper(`git commit -m "${safeMsg}"`, projectPath, 5000);
        
        if (res.success) {
          return { result: `Successfully committed: "${args.message}"\n${res.output}` };
        } else {
          return { error: 'Commit failed. You might need to configure git user.name and user.email in this project.\n' + res.output };
        }
      }

      default:
        return { error: 'Unknown tool: ' + functionName };
    }
  } catch (err) {
    return { error: 'Tool execution error: ' + err.message };
  }
}

module.exports = {
  toolDefinitions,
  executeTool
};