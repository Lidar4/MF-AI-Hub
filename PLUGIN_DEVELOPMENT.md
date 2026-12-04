# Plugin Development

Plugins extend agent behaviour with tools. This runtime executes **only built-in
tool implementations**; it does not load third-party code. A manifest maps model
tool requests onto those implementations.

## Manifest

```json
{
  "name": "text-tools",
  "version": "1.0.0",
  "description": "Text statistics for agent tool calls",
  "permissions": ["workspace.read"],
  "tools": [{
    "name": "text_stats",
    "description": "Count characters, words and lines",
    "inputSchema": { "type": "object", "properties": { "text": { "type": "string" } }, "required": ["text"] }
  }]
}
```

## Validation rules

| Field | Rule |
| --- | --- |
| `name` | 3–40 chars, `^[a-z][a-z0-9-]*$` |
| `version` | `major.minor.patch` |
| `description` | ≤ 300 chars |
| `permissions` | Subset of `network`, `workspace.read`, `workspace.write`. Unknown values are rejected, not ignored |
| `tools` | ≤ 20; unique names matching `^[a-z][a-z0-9_]*$`; each needs a description and a JSON Schema object |

Invalid manifests return **400** with a specific reason.

## Permissions

| Permission | Status |
| --- | --- |
| `workspace.read` | Allowed |
| `workspace.write` | Allowed |
| `network` | **Cannot be enabled** — no sandbox exists; enabling returns 403 |

## Built-in tool implementations

| Tool | Input | Output |
| --- | --- | --- |
| `text_stats` | `{ text }` | `{ characters, words, lines }` |
| `workspace_search` | `{ query, items[] }` | `{ count, items }` (max 10) |

`GET /api/capabilities` lists what is available on the running server.

## Execution model

When an agent runs with enabled plugins:

1. Enabled plugins' tools are advertised to the model.
2. The model replies with strict JSON — `{"tool":"name","input":{…}}` or `{"answer":"…"}`.
3. The matching implementation runs in-process with validated input.
4. The result is fed back; the loop is capped at **4 steps** to prevent runaway calls.

Every attempt is recorded (`ok`, output or error) so failures are visible rather
than silently swallowed.

## Adding a real tool

1. Implement it in `builtinTools` in `server/services/plugins.ts`, returning
   `{ ok, output }` or `{ ok: false, error }`.
2. Validate every input field — treat model output as untrusted.
3. Never read provider keys, the filesystem, or the network from a tool.
4. Add tests in `server/tests/plugins.test.ts`.

## Security boundaries

- No filesystem access.
- No network access.
- No provider keys.
- No cross-user data: every lookup is scoped to the calling user.
- No arbitrary code execution.

These are deliberate limits. Expanding them requires a real sandbox (separate
process, seccomp/container, resource limits) — not a manifest flag.
