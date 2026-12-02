// dev/ai/orchestrator.js
// Phase 4: Agent Orchestrator Loop
const { toolDefinitions, executeTool } = require('./tools');
const { loadMemory } = require('./memory');

/**
 * Runs the Agent loop.
 * @param {Object} provider - The active provider instance (Ollama/LMStudio)
 * @param {String} projectPath - Project root path
 * @param {String} modelId - The model to use
 * @param {Array} history - Previous chat history
 * @param {String} userMessage - Current message from user
 */
async function runAgentLoop(provider, projectPath, modelId, history, userMessage, allowWrite, allowExecute, onEvent) {
  let sysPrompt = "You are an AI coding assistant with access to tools. You can read files, list directories, and search code. Always use the tools to verify facts instead of guessing.\n";
  
  const mem = loadMemory(projectPath);
  if (mem && mem.identity) {
    sysPrompt += `\nProject: ${mem.identity.name}\nStack: ${mem.identity.types.join(', ')}\nRules:\n- ${mem.rules.join('\n- ')}`;
  }

  let messages = [
    { role: "system", content: sysPrompt },
    ...history,
    { role: "user", content: userMessage }
  ];

  let maxLoops = 5;
  let loopCount = 0;
  let finalResponse = null;
  let eventLog = [];

// PRIORITY C: Task Started Event
  eventLog.push({ timestamp: Date.now(), type: 'task_started', model: modelId, request: userMessage });

  while (loopCount < maxLoops) {
    loopCount++;
    if (onEvent) onEvent({ type: 'status', message: 'Thinking...' });

    const response = await provider.chat({
      model: modelId,
      messages: messages,
      tools: toolDefinitions
    });

    if (response.tool_calls && response.tool_calls.length > 0) {
      messages.push({
        role: "assistant",
        content: response.content || null,
        tool_calls: response.tool_calls
      });

      for (const toolCall of response.tool_calls) {
        const fnName = toolCall.function.name;
        const argsStr = toolCall.function.arguments;
        if (onEvent) onEvent({ type: 'tool_start', name: fnName, args: argsStr });
        
        // PRIORITY C: Log the tool request
        eventLog.push({ timestamp: Date.now(), type: 'tool_request', tool: fnName, args: argsStr });

                const resultObj = await executeTool(projectPath, toolCall, allowWrite, allowExecute);
        
        // PRIORITY C & E: Log the actual result and checkpoint ID if present
        const isSuccess = !resultObj.error;
        const eventData = { timestamp: Date.now(), type: 'tool_result', tool: fnName, success: isSuccess, result: resultObj };
        
        if (resultObj && resultObj.checkpointId) {
          eventData.checkpointId = resultObj.checkpointId; // Record snapshot ID!
        }
        
        eventLog.push(eventData);
        
        // ... (baaki code same rahega)
        
        if (onEvent) onEvent({ type: 'tool_result', name: fnName, result: resultObj });

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          name: fnName,
          content: JSON.stringify(resultObj)
        });
      }
    } else {
      finalResponse = response.content;
      break;
    }
  }

  if (!finalResponse) {
    finalResponse = "I reached my maximum thinking steps (5) but couldn't finish the task.";
  }

  return {
    content: finalResponse,
    history: messages.slice(-2),
    eventLog: eventLog,
    iterations: loopCount
  };
}

module.exports = { runAgentLoop };