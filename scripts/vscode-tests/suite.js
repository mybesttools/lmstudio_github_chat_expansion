const assert = require('assert');
const path = require('path');
const vscode = require('vscode');

const packageJson = require(path.resolve(__dirname, '..', '..', 'package.json'));
const EXTENSION_ID = `${packageJson.publisher}.${packageJson.name}`;
const EXPECTED_COMMANDS = [
  'lmstudio-copilot-expansion.refreshModels',
  'lmstudio-copilot-expansion.reviewSuggestedModelConfig',
  'lmstudio-copilot-expansion.checkConnection',
];

function authHeaders(apiKey) {
  return apiKey && apiKey.trim().length > 0
    ? { Authorization: `Bearer ${apiKey}` }
    : {};
}

function getModelsArray(body) {
  if (Array.isArray(body?.models)) {
    return body.models;
  }
  if (Array.isArray(body?.data)) {
    return body.data;
  }
  if (Array.isArray(body)) {
    return body;
  }
  return [];
}

function isLoaded(model) {
  if (typeof model?.loaded === 'boolean') {
    return model.loaded;
  }
  return Array.isArray(model?.loaded_instances) && model.loaded_instances.length > 0;
}

// LM Studio serves its native API under /api/v1; other OpenAI-compatible servers (oMLX,
// Ollama, vLLM, ...) only serve /v1. Mirrors the extension's own fallback.
async function detectApi(serverUrl, apiKey) {
  const native = await fetch(`${serverUrl}/api/v1/models`, {
    headers: authHeaders(apiKey),
    signal: AbortSignal.timeout(5000),
  });
  if (native.status !== 404 && native.status !== 405) {
    return 'lmstudio';
  }
  return 'openai';
}

async function fetchModels(serverUrl, apiKey, api = 'lmstudio') {
  const modelsPath = api === 'openai' ? '/v1/models' : '/api/v1/models';
  const response = await fetch(`${serverUrl}${modelsPath}`, {
    method: 'GET',
    headers: authHeaders(apiKey),
    signal: AbortSignal.timeout(5000),
  });

  assert(response.ok, `Expected ${modelsPath} to succeed, got ${response.status} ${response.statusText}`);
  const body = await response.json();
  const models = getModelsArray(body);
  assert(models.length > 0, `Expected ${modelsPath} to return at least one model`);
  return models;
}

async function sendTestPrompt(model) {
  const cts = new vscode.CancellationTokenSource();
  const timer = setTimeout(() => cts.cancel(), 5 * 60 * 1000);
  let text = '';
  try {
    const response = await model.sendRequest(
      [vscode.LanguageModelChatMessage.User('Reply with exactly the words: live test ok')],
      { modelOptions: { maxTokens: 200 } },
      cts.token
    );
    for await (const chunk of response.text) {
      text += chunk;
    }
  } finally {
    clearTimeout(timer);
    cts.dispose();
  }
  return text.trim();
}

/**
 * Sends a real prompt through the extension's registered chat provider (the same path Copilot
 * Chat uses): to every model behind a configured task profile, or, with no profiles, to the first
 * directly advertised server model that answers.
 */
async function assertChatThroughProvider(serverModelIds) {
  const vendor = packageJson.contributes.languageModelChatProviders[0].vendor;
  const models = await vscode.lm.selectChatModels({ vendor });
  console.log(`Provider advertises: ${models.map((m) => m.id).join(', ')}`);

  // Every configured task profile must answer: they are what "Chat Expansion Auto" routes to.
  // Profiles backed by the same model are only tested once (name is "<Label> (<model>)").
  const profiles = models.filter((m) => m.id.startsWith('task-profile:'));
  const seenBacking = new Set();
  const profileFailures = [];
  for (const model of profiles) {
    const backing = /\((.*)\)$/.exec(model.name)?.[1] ?? model.id;
    if (seenBacking.has(backing)) {
      continue;
    }
    seenBacking.add(backing);
    try {
      const text = await sendTestPrompt(model);
      assert(text.length > 0, 'empty response');
      console.log(`Live chat passed for ${model.id} (${backing}): ${JSON.stringify(text.slice(0, 120))}`);
    } catch (error) {
      profileFailures.push(`${model.id} (${backing}): ${String(error?.message ?? error).slice(0, 300)}`);
    }
  }
  assert.strictEqual(profileFailures.length, 0, `Task-profile models failed: ${profileFailures.join(' | ')}`);
  if (profiles.length > 0) {
    return;
  }

  // No task profiles configured: pass on the first directly advertised server model that answers,
  // since some listed models may not fit in memory.
  const candidates = models.filter((m) => serverModelIds.includes(m.id));
  assert(candidates.length > 0, `Expected the provider to advertise a server model (server lists: ${serverModelIds.join(', ')})`);

  const failures = [];
  for (const model of candidates) {
    try {
      const text = await sendTestPrompt(model);
      if (text.length === 0) {
        failures.push(`${model.id}: empty response`);
        continue;
      }
      console.log(`Live chat through provider passed using ${model.id} (${model.name}): ${JSON.stringify(text.slice(0, 120))}`);
      return;
    } catch (error) {
      failures.push(`${model.id}: ${String(error?.message ?? error).slice(0, 300)}`);
    }
  }
  assert.fail(`No advertised model answered a test prompt. ${failures.join(' | ')}`);
}

async function assertModelCanBeLoaded(serverUrl, apiKey) {
  const beforeModels = await fetchModels(serverUrl, apiKey);
  const unloadedModels = beforeModels
    .filter((model) => model?.type !== 'embedding' && !isLoaded(model))
    .sort((left, right) => {
      const leftSize = typeof left?.size_bytes === 'number' ? left.size_bytes : Number.MAX_SAFE_INTEGER;
      const rightSize = typeof right?.size_bytes === 'number' ? right.size_bytes : Number.MAX_SAFE_INTEGER;
      return leftSize - rightSize;
    });

  if (unloadedModels.length === 0) {
    const loadedModel = beforeModels.find((model) => model?.type !== 'embedding' && isLoaded(model));
    assert(loadedModel, 'Expected at least one non-embedding model to be exposed by LM Studio');
    console.log(`Live model-load assertion skipped: all exposed chat models are already loaded. Checked ${beforeModels.length} models.`);
    return;
  }

  const failures = [];

  for (const unloadedModel of unloadedModels) {
    const modelId = unloadedModel.key ?? unloadedModel.id;
    const loadResponse = await fetch(`${serverUrl}/api/v1/models/load`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(apiKey),
      },
      body: JSON.stringify({ model: modelId }),
      signal: AbortSignal.timeout(10 * 60 * 1000),
    });

    if (!loadResponse.ok) {
      const errorText = await loadResponse.text();
      failures.push(`${modelId}: ${loadResponse.status} ${loadResponse.statusText}${errorText ? ` ${errorText}` : ''}`);
      continue;
    }

    const loadBody = await loadResponse.json();
    assert.strictEqual(loadBody.status, 'loaded', `Expected LM Studio load response status to be loaded for ${modelId}`);

    await executeAllowingRefusedDialog('lmstudio-copilot-expansion.refreshModels');

    const afterModels = await fetchModels(serverUrl, apiKey);
    const nowLoaded = afterModels.find((model) => (model.key ?? model.id) === modelId);
    assert(nowLoaded, `Expected model to remain present after load: ${modelId}`);
    assert(
      isLoaded(nowLoaded),
      `Expected model to be reported as loaded after API load: ${modelId}`
    );

    console.log(`Live model-load assertion passed using model: ${modelId}`);
    return;
  }

  assert.fail(
    `Expected at least one unloaded chat model to be loadable via the LM Studio API, but all candidates failed. ${failures.join(' | ')}`
  );
}

// Refresh Models ends by offering a suggested task-profile config in a modal dialog when the
// advisor disagrees with the current one. The test host refuses dialogs, so that rejection is
// expected here; the refresh itself has already happened by then.
async function executeAllowingRefusedDialog(commandId) {
  try {
    await vscode.commands.executeCommand(commandId);
  } catch (error) {
    if (!String(error?.message ?? error).includes('refused to show dialog in tests')) {
      throw error;
    }
    console.log(`${commandId}: skipped the suggested-config dialog (dialogs are refused in tests)`);
  }
}

async function assertCommandsRegistered() {
  const commands = await vscode.commands.getCommands(true);
  for (const commandId of EXPECTED_COMMANDS) {
    assert(commands.includes(commandId), `Expected command to be registered: ${commandId}`);
  }
}

async function assertLiveConnection() {
  const config = vscode.workspace.getConfiguration('lmstudio-copilot-expansion');
  const serverUrl = config.get('serverUrl', 'http://localhost:1234');
  const apiKey = config.get('apiKey', '');

  assert(apiKey && apiKey.trim().length > 0, 'Live smoke test requires lmstudio-copilot-expansion.apiKey in the active VS Code profile');

  const api = await detectApi(serverUrl, apiKey);
  console.log(`Live test against ${serverUrl} (${api === 'openai' ? 'OpenAI-compatible' : 'LM Studio native'} API)`);
  const serverModels = await fetchModels(serverUrl, apiKey, api);

  await vscode.commands.executeCommand('lmstudio-copilot-expansion.checkConnection');
  await executeAllowingRefusedDialog('lmstudio-copilot-expansion.refreshModels');

  if (api === 'lmstudio') {
    // Model load management only exists on LM Studio's native API.
    await assertModelCanBeLoaded(serverUrl, apiKey);
  }
  await assertChatThroughProvider(serverModels.map((m) => m.key ?? m.id));
}

async function run() {
  const extension = vscode.extensions.getExtension(EXTENSION_ID);
  assert(extension, `Extension not found: ${EXTENSION_ID}`);

  await extension.activate();
  assert(extension.isActive, 'Extension should be active after activation');

  await assertCommandsRegistered();

  if (process.env.LMSTUDIO_LIVE_SMOKE === '1') {
    await assertLiveConnection();
    console.log('Live VS Code smoke test passed.');
    return;
  }

  console.log('VS Code integration test passed.');
}

module.exports = { run };