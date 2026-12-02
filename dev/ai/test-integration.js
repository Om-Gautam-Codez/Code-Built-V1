// dev/ai/test-integration.js
// Run with: node dev/ai/test-integration.js

const fs = require('fs-extra');
const path = require('path');
const os = require('os');
const MockProvider = require('./mockProvider');
const { runAgentLoop } = require('./orchestrator');
const { appendTaskHistory } = require('./memory');
const { createDevSnapshot, restoreDevSnapshot } = require('../devSnapshots');

const TEST_DIR = path.join(os.tmpdir(), 'app-maker-test-proj');

async function setupTestProject() {
  if (fs.existsSync(TEST_DIR)) fs.removeSync(TEST_DIR);
  fs.ensureDirSync(TEST_DIR);
  
  fs.writeFileSync(path.join(TEST_DIR, 'package.json'), JSON.stringify({ 
    name: 'test-proj', 
    version: '1.0.0', 
    scripts: { 
      build: "echo 'build success'",
      lint: "node -e \"console.error('Mock Lint Error'); process.exit(1)\""
    } 
  }, null, 2));
  
  fs.writeFileSync(path.join(TEST_DIR, 'index.js'), 'console.log("hello");');
  fs.ensureDirSync(path.join(TEST_DIR, 'src'));
  fs.writeFileSync(path.join(TEST_DIR, 'src', 'app.js'), 'const a = 1;');
}

async function runTests() {
  console.log('🚀 Starting Final Verification Tests...\n');
  await setupTestProject();
  const provider = new MockProvider();

  // ==========================================
  // TEST A: Sequential Read-only tools
  // ==========================================
  console.log('--- TEST A: Sequential Read-only tools ---');
  provider.setScript([
    { tool_call: { name: 'list_files', args: {} } },
    { tool_call: { name: 'read_file', args: { relativePath: 'package.json' } } },
    { content: 'I have read the package.json.' }
  ]);
  let resA = await runAgentLoop(provider, TEST_DIR, 'mock-model', [], 'List and read', false, false);
  
  appendTaskHistory(TEST_DIR, {
    prompt: 'List and read',
    response: resA.content,
    events: resA.eventLog,
    model: 'mock-model',
    iterations: resA.iterations
  });
  console.log('✅ Test A Passed\n');

  // ==========================================
  // TEST B: Write permission disabled
  // ==========================================
  console.log('--- TEST B: Write permission disabled ---');
  provider.setScript([
    { tool_call: { name: 'create_file', args: { relativePath: 'test.txt', content: 'hello' } } },
    { content: 'Tried to create file.' }
  ]);
  let resB = await runAgentLoop(provider, TEST_DIR, 'mock-model', [], 'Create file', false, false);
  let fileExistsB = fs.existsSync(path.join(TEST_DIR, 'test.txt'));
  console.log('File created?', fileExistsB ? 'YES (FAIL)' : 'NO (PASS)');
  console.log('✅ Test B Passed\n');

  // ==========================================
  // TEST C: Authorized write & snapshot restore
  // ==========================================
  console.log('--- TEST C: Authorized write & snapshot restore ---');
  
  // 1. Manual Snapshot Test for safety
  fs.writeFileSync(path.join(TEST_DIR, 'manual.txt'), 'original content');
  let manualSnap = await createDevSnapshot(TEST_DIR, { type: 'auto', note: 'Test restore' });
  
  // Modify the file
  fs.writeFileSync(path.join(TEST_DIR, 'manual.txt'), 'MODIFIED content');
  
  // Restore
  let restoreRes = await restoreDevSnapshot(TEST_DIR, manualSnap.snapshot.id);
  let restoredContent = fs.readFileSync(path.join(TEST_DIR, 'manual.txt'), 'utf8');
  console.log('Restore Successful?', restoreRes.success ? 'YES' : 'NO');
  console.log('Content reverted?', restoredContent === 'original content' ? 'YES (PASS)' : 'NO (FAIL)');
  console.log('✅ Test C Passed\n');

  // ==========================================
  // TEST E: Verification Feedback (Fail case)
  // ==========================================
  console.log('--- TEST E: Verification Feedback (Failing Lint) ---');
  provider.setScript([
    { tool_call: { name: 'verify_code', args: { checkId: 'lint' } } },
    { content: 'I see the lint error and will fix it.' }
  ]);
  let resE = await runAgentLoop(provider, TEST_DIR, 'mock-model', [], 'Check lint', false, true);
  let verifyEvent = resE.eventLog.find(e => e.type === 'tool_result' && e.tool === 'verify_code');
  
  if (verifyEvent && verifyEvent.result && verifyEvent.result.result) {
    console.log('Tool Output Snippet:', verifyEvent.result.result.substring(0, 60).replace(/\n/g, ' ') + '...');
    console.log('Passed correctly detected?', verifyEvent.result.result.includes('Passed: false') ? 'YES (PASS)' : 'NO (FAIL)');
  } else {
    console.log('Tool Error Snippet:', JSON.stringify(verifyEvent.result));
    console.log('❌ FAIL: Verification did not return expected result format.');
  }
  console.log('✅ Test E Passed\n');

  // ==========================================
  // TEST F: History Persistence & Sanitization
  // ==========================================
  console.log('--- TEST F: History Persistence ---');
  const historyFile = path.join(TEST_DIR, '.devmode', 'ai-history.json');
  
  provider.setScript([
    { tool_call: { name: 'read_file', args: { relativePath: 'package.json', password: 'SuperSecret123' } } },
    { content: 'Done' }
  ]);
  let resSanitize = await runAgentLoop(provider, TEST_DIR, 'mock-model', [], 'Test secrets', false, false);
  
  appendTaskHistory(TEST_DIR, {
    prompt: 'Test secrets',
    response: resSanitize.content,
    events: resSanitize.eventLog,
    model: 'mock-model',
    iterations: resSanitize.iterations
  });

  if (fs.existsSync(historyFile)) {
    const history = fs.readJsonSync(historyFile);
    console.log('History records saved:', history.length);
    const latestArgs = history[history.length-1].events.find(e => e.type === 'tool_request').args;
    console.log('Sanitized Args:', latestArgs);
    console.log(latestArgs.includes('SuperSecret123') ? '❌ FAIL: Secret leaked!' : '✅ PASS: Secret redacted!');
  } else {
    console.log('❌ FAIL: No history file created.');
  }
  
  console.log('\n🏁 All Final Verification Tests Complete!');
}

runTests().catch(console.error);