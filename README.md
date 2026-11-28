# GitHub Chat Expansion by MyBestTools

**Use your own local models in GitHub Copilot Chat.** GitHub Chat Expansion connects Copilot Chat in VS Code to a model server you run yourself: [LM Studio](https://lmstudio.ai), or any server with an OpenAI-compatible API such as oMLX, Ollama, vLLM, llama.cpp server or mlx-lm. Your models appear in the Copilot Chat model picker next to the built-in ones.

Chats with these models are handled by the server you configure, which can be on your machine, on your home network, or reached through an SSH tunnel.

> Formerly **LM Studio Copilot Expansion**. Existing installs update in place and keep their settings (setting keys still start with `lmstudio-copilot-expansion.`).

## Features

- **Local models in Copilot Chat**: every chat model your server exposes is listed in the model picker, with its real context length when the server reports it.
- **Streaming and tool calling**: responses stream into the chat, and models that support function calling can use Copilot's tools plus built-in file, search, codebase-index and terminal tools. The terminal tool can be turned off.
- **Works with LM Studio and OpenAI-compatible servers**: the extension detects which API the server speaks. With LM Studio it also loads models on demand and reloads them with a bigger context window when a conversation needs one.
- **Chat Expansion Auto**: an optional picker entry that sends each conversation to the best-fitting model (quick, coding, planning, tool use, review or vision) and can switch models mid-conversation.
- **Home-network gating**: optionally activate only on your home network, so the extension doesn't try to reach your server from elsewhere.

## Requirements

- VS Code 1.104.0 or later with GitHub Copilot Chat
- [.NET 8 runtime](https://dotnet.microsoft.com/download/dotnet/8.0) installed and on `PATH`. The extension's chat and tool logic runs in a bundled .NET backend process.
- A running model server with at least one chat model: LM Studio (default `http://localhost:1234`) or an OpenAI-compatible server

## Quick Start

1. Install this extension and start your model server.
2. Set `lmstudio-copilot-expansion.serverUrl` to the server's address, without `/v1`. LM Studio's default `http://localhost:1234` needs no change; for oMLX use `http://localhost:8000`.
3. If the server requires an API key, set `lmstudio-copilot-expansion.apiKey`.
4. Run **GitHub Chat Expansion: Check Server Connection** from the Command Palette.
5. Open Copilot Chat, pick a model from the **Chat Expansion** group in the model picker, and send a prompt.

The extension doesn't start or stop your server. It only talks to the configured API endpoint.

## Connection Modes

Local and remote servers are handled the same way. The extension detects which API the server speaks:

- **LM Studio** (native `/api/v1` API): models are listed with their load state and context length, and the extension loads or reloads models itself, with a larger context window when a request needs one.
- **OpenAI-compatible servers** (only `/v1`): models come from `/v1/models` and chat goes through `/v1/chat/completions`. The server loads and unloads models on its own, so `modelIdleTtl` has no effect. Context length is read from `max_model_len`/`context_length` if the server reports it; otherwise `maxInputTokens` is used.

### Using oMLX (or another OpenAI-compatible server)

```jsonc
"lmstudio-copilot-expansion.serverUrl": "http://localhost:8000", // no /v1 suffix
"lmstudio-copilot-expansion.apiKey": "<the server's API key>"
```

Model IDs differ between servers, so update any `taskTypeModels` entries to the IDs the new server lists.

Examples:

- Local LM Studio server: `http://localhost:1234`
- Local oMLX server: `http://localhost:8000`
- Remote LM Studio server: `http://your-server:1234`
- SSH tunnel to a remote server: `http://localhost:1234`

As long as the API endpoint responds and exposes a model list, the extension treats all of these the same. If you tunnel a remote LM Studio over SSH, its URL on your local machine will be `http://localhost:1234`, and the extension talks to it exactly the same as a real local server — no extra configuration needed.

### Manual provider JSON fallback

If the VS Code GUI for adding a custom chat model is bugged, you can fall back to a manual provider definition. The `customendpoint` provider config is a top-level **array** of provider objects — paste an entry like this:

```json
[
  {
    "name": "LM Studio",
    "vendor": "customendpoint",
    "apiKey": "lm-studio",
    "apiType": "chat-completions",
    "models": [
      {
        "id": "qwen/qwen3.6-27b",
        "name": "qwen/qwen3.6-27b",
        "url": "http://YOUR_TAILSCALE_IP:1234/v1/chat/completions",
        "toolCalling": true,
        "vision": false,
        "maxInputTokens": 80000,
        "maxOutputTokens": 16000,
        "streaming": true
      }
    ]
  }
]
```

Replace the model `id`, display `name`, and `url` with the values exposed by your LM Studio server. Set `toolCalling` and `vision` to match the capabilities of the model you are exposing.

## Important Settings

Most users can leave the defaults alone. These are the settings that matter most:

- `lmstudio-copilot-expansion.serverUrl`: model server URL, without `/v1` (default: `http://localhost:1234`)
- `lmstudio-copilot-expansion.apiKey`: API key sent as a Bearer token when the server requires one
- `lmstudio-copilot-expansion.autoRefreshModels`: Refresh available models from the server on startup
- `lmstudio-copilot-expansion.enableToolCalling`: Enable tool calling for supported models
- `lmstudio-copilot-expansion.maxTools`: Limit the number of tools exposed per request
- `lmstudio-copilot-expansion.logLevel`: Controls output logging verbosity. Default is `verbose`; set to `info`, `warning`, `error`, or `none`.
- `lmstudio-copilot-expansion.homeSubnets`: CIDR ranges (e.g. `192.168.1.0/24`) that count as your "home" network. When set, the extension checks this machine's current IP addresses against these ranges on startup and skips activation entirely if none match, so it doesn't try to reach your model server when you're away from its network. Ignored when `serverUrl` points at `localhost`/`127.0.0.1`/`::1`, since a loopback server is reachable regardless of network. Leave empty (default) to always activate.

## Commands

- `GitHub Chat Expansion: Refresh Available Models`
- `GitHub Chat Expansion: Review Suggested Model Config`
- `GitHub Chat Expansion: Check Server Connection`

## Optional Features

### Chat Expansion Auto

Pick "Chat Expansion Auto" in the model picker instead of a specific model, and the extension routes each new conversation to whichever backing model fits it best — a quick model for short edits, a coding-tuned model for general work, a large-context model for planning/synthesis, a vision model when images are attached, and so on. It asks a currently loaded model to classify the request (falling back to a cheap heuristic if none is loaded or classification fails), then reuses that same pick for the rest of the conversation rather than re-classifying on every turn, since switching LM Studio models mid-chat means an unload/reload that can take real time. It shows which model it routed to as a short note at the start of the first response. It draws from `taskTypeModels` when configured for a profile, otherwise falls back to the best-scoring available model for that profile. Disable with `lmstudio-copilot-expansion.enableAutoModel`.

The active model is also made aware it can hand off the rest of the conversation itself, via a `mbt_lmstudio_switch_model` tool — only offered while "Chat Expansion Auto" is selected, never when you've pinned a specific model directly. If the model decides mid-conversation that a different profile fits better (e.g. it needs a bigger context window, or the remaining work is a much lighter follow-up), it can call the tool and the next response comes from the newly picked model.

### Image Generation

Image generation is not built into this extension — configure it server-side as an MCP server instead, so it's available to any MCP-compatible client, not just this extension. See [Local MCPs with LM Studio](https://www.mybesttools.com/posts/lm-studio-local-mcps) for setup instructions.

## Troubleshooting

### Models not appearing

- Make sure the model server is running
- With LM Studio, make sure its API server is enabled and the model is downloaded
- Check `lmstudio-copilot-expansion.serverUrl` (no `/v1` suffix) and `lmstudio-copilot-expansion.apiKey`
- Run `GitHub Chat Expansion: Check Server Connection`. If the GitHub Chat Expansion output channel reports a 401, the API key is wrong.

### Slow responses

- Speed depends on your hardware and the model size
- Consider using a smaller/faster model
- Increase the timeout in settings if needed

## Development

The extension itself (chat provider/tool registration, VS Code UI) is TypeScript in `src/`. All model server API, tool-calling, and model-scoring logic lives in the C# backend under `backend/`, which the extension spawns as a child process and talks to over stdio (see `backend/Program.cs` and `src/backend-process.ts` for the protocol). Building the extension always rebuilds and republishes that backend alongside the TypeScript bundle.

```bash
# Install dependencies
npm install

# Run the repo validations
npm test
npm run lint
npm run test:integration
npm run test:live

# Compile and watch (TypeScript only; re-run build:backend after C# changes)
npm run watch

# Build just the backend
npm run build:backend

# Package the extension (TypeScript + backend)
npm run package

# Build a VSIX for local install / Marketplace submission
npm run package:vsix
```

`npm run test:integration` launches the extension in an Extension Development Host and verifies activation plus command registration.

`npm run test:live` does the same, but seeds a temporary VS Code profile from your current settings so it can exercise a real LM Studio connection with the configured `lmstudio-copilot-expansion.apiKey`.

## License

GPL-3.0
