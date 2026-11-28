# Changelog

## [1.4.3] - 2026-11-28

### Changed

Text the extension writes into chat now uses the new name: the routing note is `[Chat Expansion Auto → model]`, model hand-offs say `[Chat Expansion switched to model]`, and advisories start with `[Chat Expansion advisor]`. Conversations started on earlier versions keep their routing, because the old `LM Studio` markers are still recognized. The default terminal for the terminal tool is now called "Chat Expansion Terminal"; a name you set yourself is kept.

### Fixed

The per-request model advisor no longer recommends a profile that runs the model already in use (for example "use Tool Use (Ornith)" while Ornith is answering). It no longer warns that a model "does not advertise tool-use training" when the server simply doesn't report that, which was every model on OpenAI-compatible servers. The "consider splitting the workflow" tip now only appears alongside a real warning, and only when the quick and planning profiles use different models.

## [1.4.2] - 2026-11-28

### Fixed

On oMLX, models too large for the server's current memory ceiling are no longer suggested for task profiles or picked by "Chat Expansion Auto". Previously the extension had no size information for OpenAI-compatible servers and could recommend a model that fails with a 507 "does not fit" error. The extension now reads oMLX's `/v1/models/status` for each model's memory footprint, real loaded state and the current memory ceiling, logs which models are too large, and keeps them in the model picker without routing to them. Other OpenAI-compatible servers are unaffected. Models that oMLX reports as vision models (`vlm`) are now advertised as accepting images.

Activation no longer waits on the startup task-profile config check. When that check suggested a different config, activation waited for a model call and a modal dialog before finishing.

### Changed

The live test (`npm run test:live`) works against OpenAI-compatible servers and sends a prompt to every model behind a configured task profile. `@vscode/test-electron` is upgraded to 3.1.0, which can launch VS Code 1.110 and later.

## [1.4.1] - 2026-11-28

### Changed

Rewrote the Marketplace introduction and README for the GitHub Chat Expansion name and OpenAI-compatible server support, with a feature overview and a quick start that covers both LM Studio and servers like oMLX. Command names and troubleshooting steps in the README now match the extension.

## [1.4.0] - 2026-11-28

### Added

Support for OpenAI-compatible servers such as oMLX, Ollama, vLLM, llama.cpp server and mlx-lm. When the configured server has no LM Studio native API (`/api/v1/models` returns 404), the extension falls back to `/v1/models` for discovery and leaves model loading to the server. It reads context length from `max_model_len`/`context_length` when the server reports it, and skips embedding, reranker and audio models. A 401 from the server is now logged as an API-key problem.

### Changed

The extension is now called **GitHub Chat Expansion**. Its Marketplace ID and setting keys (`lmstudio-copilot-expansion.*`) are unchanged, so existing installs update in place and keep their settings. Commands, the output channel, the model-picker group and the auto-routing entry ("Chat Expansion Auto") now use the new name, and setting descriptions no longer assume LM Studio.

## [1.3.2] - 2026-07-31

### Fixed

The 1.3.1 connection check didn't cover every path: the model advertiser's "unknown task-profile model" warning and the startup config-advisor's "no longer on the server" check both still ran against an empty model list while the server was unreachable, misreporting every configured task-profile model as removed/unknown instead of just unreachable. Both now stay silent when there's no model list to check against.

## [1.3.1] - 2026-07-31

### Fixed

The extension no longer tries to evaluate models when the configured LM Studio server can't be reached. Model list refresh (on activation, config changes, and the manual "Refresh Models" command), the task-profile config advisor, and "LM Studio Auto" per-request classification/routing now all check the connection first and skip/fail fast with a clear message instead of attempting a doomed network call.

## [1.3.0] - 2026-07-16

### Added

New `homeSubnets` setting: a list of CIDR ranges (e.g. `192.168.1.0/24`) that count as your "home" network. When set, the extension checks this machine's current IP addresses against these ranges on startup and skips activation entirely — no backend process, no provider registration — if none match, so it doesn't try to reach your LM Studio server when you're away from its network (e.g. at work or on public Wi-Fi). The check is skipped whenever `serverUrl` points at `localhost`/`127.0.0.1`/`::1`, since a loopback server is reachable regardless of network. Leave `homeSubnets` empty (the default) to always activate.

## [1.2.4] - 2026-07-12

### Fixed

Removed references to the Marketplace PAT leak from the changelog.

## [1.2.3] - 2026-07-12

### Fixed

.vscodeignore did not exclude the local publish.sh helper script, so vsce was bundling it straight into the packaged .vsix. publish.sh is now excluded from the package.

## [1.2.2] - 2026-07-12

### Fixed

The manual provider JSON fallback example in the README was missing the top-level array wrapper the customendpoint provider actually requires — pasted as-is it would fail to load. The License section said MIT while LICENSE/package.json say GPL-3.0; the switch-model tool was referenced by its display name instead of its registered tool name (mbt_lmstudio_switch_model); and the Commands list was missing LM Studio: Review Suggested Model Config.

## [1.2.1] - 2026-07-12

### Fixed

The README described a `treatAsRemote` setting that skips "local CLI operations" (auto-start, `lms ls` model discovery, `lms server stop`) for SSH-tunneled remote servers. No such setting, CLI invocation, or auto-start/stop behavior exists in the extension — it only ever talks to the configured HTTP API, as the same document states elsewhere. The fabricated section has been removed.

## [1.2.0] - 2026-07-12

### Added

The active model can now hand off the rest of a conversation itself: a new `mbt_lmstudio_switch_model` tool lets it request a different task profile mid-conversation (e.g. it realizes it needs a bigger context window, or the remaining work is much lighter than expected). The tool is only ever offered when "LM Studio Auto" is selected — a directly-pinned model selection stays pinned, so answers never silently come from elsewhere while the picker shows something else. The switch takes effect starting with the model's next response and, like the initial Auto classification, sticks for the rest of the conversation.

## [1.1.0] - 2026-07-12

### Added

New "LM Studio Auto" entry in the model picker (`lmstudio-copilot-expansion.enableAutoModel`, default on). When selected, the extension classifies the first request of a conversation into one of the existing task profiles (quick/coding/planning/toolUse/vision/review) — asking a currently loaded model to pick, with a cheap heuristic fallback — and routes to the best-fitting backing model (preferring a `taskTypeModels` override when configured for that profile). The pick sticks for the rest of the conversation instead of re-classifying every turn, since switching LM Studio models mid-chat can require a real unload/reload. The response opens with a short note naming which model it routed to.

## [1.0.2] - 2026-07-12

### Added

Configured task-profile models (`taskTypeModels` in settings) are now verified against the connected LM Studio server on every startup, not just once. If a configured model id no longer resolves to any model on the server (deleted, renamed, or the server points somewhere else now), the extension surfaces a "Save suggested config" prompt with replacement picks — and, unlike the existing one-time heuristic suggestion, this check re-prompts on every startup until the broken entry is fixed.

## [1.0.1] - 2026-07-12

### Fixed

Tool-call stream chunks sent from the C# backend to the TypeScript extension host used a flat wire shape (`{ type: "toolCall", id, name, arguments }`) that didn't match what the extension host expected (`{ toolCall: { id, type, function: { name, arguments } } }`). As a result, tool calls were parsed correctly by the backend but silently dropped before reaching VS Code's chat UI — text-only responses worked, but any response containing a tool call (e.g. `create_file`) produced no visible output. The backend now emits the shape the extension host already expected.

## [1.0.0] - 2026-07-11

### Initial Release

All LM Studio HTTP/SSE handling, task-profile scoring and advisories, tool budgeting, and the terminal/file/codebase-index tool implementations were built into a new C# (.NET 8) backend process, spawned and driven by the TypeScript extension over a stdio JSON protocol. The TypeScript side is a thin shell responsible only for the VS Code-specific contribution points (chat provider/tool registration, settings, commands, output channel) that must run in the Node.js extension host. Running the extension now requires the .NET 8 runtime to be installed.
