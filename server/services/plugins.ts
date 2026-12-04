/**
 * Plugin architecture: manifest validation, permission gating and a real,
 * bounded tool-calling loop.
 *
 * Security model: plugins never receive network access, the filesystem, or
 * provider keys. They are pure functions over validated JSON input. A plugin the
 * user has not explicitly enabled and whose declared permissions have not been
 * granted is never executed.
 */
import type { DB } from '../db/index.ts';
import { badRequest, conflict, forbidden, notFound } from '../lib/http.ts';
import { newId } from '../lib/crypto.ts';
import { complete, type ChatMessage } from './ai.ts';
import type { ProviderId } from '../lib/config.ts';

export type Permission = 'network' | 'workspace.read' | 'workspace.write';

export type ToolSchema = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
};

export type PluginManifest = {
  name: string;
  version: string;
  description: string;
  permissions: Permission[];
  tools: ToolSchema[];
};

const NAME_RE = /^[a-z][a-z0-9-]{2,39}$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const TOOL_NAME_RE = /^[a-z][a-z0-9_]{2,63}$/;
const ALLOWED_PERMISSIONS: Permission[] = ['network', 'workspace.read', 'workspace.write'];

export class ManifestError extends Error {}

/** Validates an untrusted manifest. Rejects unknown permissions rather than ignoring them. */
export function validateManifest(raw: unknown): PluginManifest {
  if (!raw || typeof raw !== 'object') throw new ManifestError('manifest must be an object');
  const m = raw as Record<string, unknown>;

  const name = typeof m.name === 'string' ? m.name.trim() : '';
  if (!NAME_RE.test(name)) throw new ManifestError('name must be 3-40 chars, lowercase letters, digits and hyphens');

  const version = typeof m.version === 'string' ? m.version.trim() : '';
  if (!VERSION_RE.test(version)) throw new ManifestError('version must look like 1.0.0');

  const description = typeof m.description === 'string' ? m.description.trim() : '';
  if (description.length > 300) throw new ManifestError('description must be at most 300 characters');

  const permissions = m.permissions ?? [];
  if (!Array.isArray(permissions)) throw new ManifestError('permissions must be an array');
  for (const p of permissions) {
    if (!ALLOWED_PERMISSIONS.includes(p as Permission)) {
      throw new ManifestError(`unknown permission: ${String(p)}. Allowed: ${ALLOWED_PERMISSIONS.join(', ')}`);
    }
  }

  const tools = m.tools ?? [];
  if (!Array.isArray(tools)) throw new ManifestError('tools must be an array');
  if (tools.length > 20) throw new ManifestError('a plugin may declare at most 20 tools');
  const seen = new Set<string>();
  const parsedTools: ToolSchema[] = tools.map((t, i) => {
    if (!t || typeof t !== 'object') throw new ManifestError(`tools[${i}] must be an object`);
    const tool = t as Record<string, unknown>;
    const toolName = typeof tool.name === 'string' ? tool.name.trim() : '';
    if (!TOOL_NAME_RE.test(toolName)) throw new ManifestError(`tools[${i}].name must be a valid identifier`);
    if (seen.has(toolName)) throw new ManifestError(`duplicate tool name: ${toolName}`);
    seen.add(toolName);
    if (typeof tool.description !== 'string' || !tool.description.trim()) {
      throw new ManifestError(`tools[${i}].description is required`);
    }
    const inputSchema = tool.inputSchema;
    if (!inputSchema || typeof inputSchema !== 'object' || Array.isArray(inputSchema)) {
      throw new ManifestError(`tools[${i}].inputSchema must be a JSON Schema object`);
    }
    return {
      name: toolName,
      description: tool.description.trim().slice(0, 300),
      inputSchema: inputSchema as Record<string, unknown>
    };
  });

  return { name, version, description, permissions: permissions as Permission[], tools: parsedTools };
}

/**
 * Built-in tool implementations. Signals (`ok`, `errorCode`) are returned as data
 * so a failure is reported to the model and recorded in run history rather than
 * being thrown away.
 */
type ToolResult = { ok: boolean; output?: unknown; error?: string };
type ToolImpl = (input: Record<string, unknown>) => Promise<ToolResult>;

const builtinTools: Record<string, ToolImpl> = {
  workspace_search: async input => {
    const q = typeof input.query === 'string' ? input.query.trim().toLowerCase() : '';
    if (!q) return { ok: false, error: 'query is required' };
    // Demonstrate a real, deterministic tool over caller-supplied items.
    const items = Array.isArray(input.items) ? input.items : [];
    const hits = items.filter(item => JSON.stringify(item).toLowerCase().includes(q));
    return { ok: true, output: { count: hits.length, items: hits.slice(0, 10) } };
  },
  text_stats: async input => {
    const text = typeof input.text === 'string' ? input.text : '';
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    return { ok: true, output: { characters: text.length, words, lines: text ? text.split('\n').length : 0 } };
  }
};

export function toolImplementations(): string[] {
  return Object.keys(builtinTools);
}

export type PluginRecord = {
  id: string; name: string; version: string; manifest: PluginManifest;
  enabled: boolean; config: Record<string, unknown>; createdAt: string;
};

type PluginRow = {
  id: string; name: string; version: string; manifest: string;
  enabled: number; config: string; created_at: string;
};

const toRecord = (row: PluginRow): PluginRecord => ({
  id: row.id, name: row.name, version: row.version,
  manifest: JSON.parse(row.manifest) as PluginManifest,
  enabled: Boolean(row.enabled),
  config: JSON.parse(row.config) as Record<string, unknown>,
  createdAt: row.created_at
});

export function listPlugins(db: DB, userId: string): PluginRecord[] {
  return (db.prepare('SELECT * FROM plugins WHERE user_id = ? ORDER BY created_at DESC').all(userId) as PluginRow[])
    .map(toRecord);
}

export function installPlugin(db: DB, userId: string, raw: unknown): PluginRecord {
  let manifest: PluginManifest;
  try {
    manifest = validateManifest(raw);
  } catch (err) {
    // A bad manifest is a client error, not a server fault.
    if (err instanceof ManifestError) throw badRequest(`Invalid plugin manifest: ${err.message}`);
    throw err;
  }
  const existing = db.prepare('SELECT id FROM plugins WHERE user_id = ? AND name = ?')
    .get(userId, manifest.name);
  if (existing) throw conflict(`plugin "${manifest.name}" is already installed`);

  const id = newId();
  db.prepare(`INSERT INTO plugins (id, user_id, name, version, manifest, enabled, config, created_at)
              VALUES (?, ?, ?, ?, ?, 0, '{}', ?)`)
    .run(id, userId, manifest.name, manifest.version, JSON.stringify(manifest), new Date().toISOString());

  return toRecord(db.prepare('SELECT * FROM plugins WHERE id = ?').get(id) as PluginRow);
}

function ownedPlugin(db: DB, userId: string, id: string): PluginRecord {
  const row = db.prepare('SELECT * FROM plugins WHERE id = ? AND user_id = ?').get(id, userId) as PluginRow | undefined;
  if (!row) throw notFound('Plugin not found');
  return toRecord(row);
}

export function setPluginEnabled(db: DB, userId: string, id: string, enabled: boolean): PluginRecord {
  const plugin = ownedPlugin(db, userId, id);
  if (enabled && plugin.manifest.permissions.includes('network')) {
    // This runtime has no network sandbox for third-party code, so it must not
    // claim to honour a network permission it cannot enforce.
    throw forbidden('This plugin declares the "network" permission, which this runtime cannot sandbox. It cannot be enabled.');
  }
  db.prepare('UPDATE plugins SET enabled = ? WHERE id = ? AND user_id = ?').run(enabled ? 1 : 0, id, userId);
  return ownedPlugin(db, userId, id);
}

export function updatePluginConfig(db: DB, userId: string, id: string, config: Record<string, unknown>): PluginRecord {
  ownedPlugin(db, userId, id);
  db.prepare('UPDATE plugins SET config = ? WHERE id = ? AND user_id = ?')
    .run(JSON.stringify(config), id, userId);
  return ownedPlugin(db, userId, id);
}

export function uninstallPlugin(db: DB, userId: string, id: string): void {
  ownedPlugin(db, userId, id);
  db.prepare('DELETE FROM plugins WHERE id = ? AND user_id = ?').run(id, userId);
}

export type ToolRun = {
  pluginName: string; tool: string; input: unknown; ok: boolean; output?: unknown; error?: string;
};

/**
 * Runs a bounded tool-calling loop: the model may request tools, results are fed
 * back, and the loop stops at MAX_STEPS so a misbehaving model cannot spin.
 */
const MAX_STEPS = 4;

export async function runAgentWithTools(
  db: DB,
  userId: string,
  opts: { provider: ProviderId; model: string; instructions: string; prompt: string }
): Promise<{ text: string; runs: ToolRun[]; usage: { promptTokens: number; completionTokens: number; totalTokens: number } }> {
  const enabled = listPlugins(db, userId).filter(p => p.enabled);
  const tools = enabled.flatMap(p => p.manifest.tools.map(t => ({ ...t, pluginName: p.name })));

  const messages: ChatMessage[] = [
    { role: 'system', content: opts.instructions || 'You are a helpful assistant.' },
    { role: 'user', content: opts.prompt }
  ];

  const runs: ToolRun[] = [];
  let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };

  for (let step = 0; step < MAX_STEPS; step++) {
    // Only advertise tools whose implementation actually exists.
    const callable = tools.filter(t => t.name in builtinTools);
    const plan = await planToolCall(db, opts.provider, opts.model, messages, callable);
    usage = {
      promptTokens: usage.promptTokens + plan.usage.promptTokens,
      completionTokens: usage.completionTokens + plan.usage.completionTokens,
      totalTokens: usage.totalTokens + plan.usage.totalTokens
    };

    if (!plan.tool) {
      return { text: plan.text || '', runs, usage };
    }

    const impl = builtinTools[plan.tool.name];
    if (!impl) {
      runs.push({ pluginName: plan.tool.pluginName, tool: plan.tool.name, input: plan.tool.input, ok: false, error: 'no implementation' });
      return { text: plan.text || 'Requested a tool that is not implemented.', runs, usage };
    }

    let result: ToolResult;
    try {
      result = await impl(plan.tool.input);
    } catch (err) {
      result = { ok: false, error: (err as Error).message };
    }
    runs.push({
      pluginName: plan.tool.pluginName, tool: plan.tool.name, input: plan.tool.input,
      ok: result.ok, output: result.output, error: result.error
    });

    messages.push({ role: 'assistant', content: `Calling tool ${plan.tool.name} with input ${JSON.stringify(plan.tool.input)}` });
    messages.push({ role: 'user', content: `Tool ${plan.tool.name} returned: ${JSON.stringify(result)}. Answer the original request now using this result.` });
  }

  const final = await complete({ provider: opts.provider, model: opts.model, messages });
  return {
    text: final.text,
    runs,
    usage: {
      promptTokens: usage.promptTokens + final.usage.promptTokens,
      completionTokens: usage.completionTokens + final.usage.completionTokens,
      totalTokens: usage.totalTokens + final.usage.totalTokens
    }
  };
}

/**
 * Asks the model to either answer or request a single tool call, constrained to
 * a strict JSON shape. Keeps the protocol provider-agnostic and easy to test.
 */
async function planToolCall(
  _db: DB,
  provider: ProviderId,
  model: string,
  messages: ChatMessage[],
  tools: { name: string; description: string; inputSchema: Record<string, unknown>; pluginName: string }[]
): Promise<{ text?: string; usage: { promptTokens: number; completionTokens: number; totalTokens: number }; tool?: { name: string; input: Record<string, unknown>; pluginName: string } }> {
  if (tools.length === 0) {
    const result = await complete({ provider, model, messages });
    return { text: result.text, usage: result.usage };
  }

  const catalogue = tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
  const guard: ChatMessage = {
    role: 'system',
    content: `You can call one of these tools: ${JSON.stringify(catalogue)}. ` +
      `Reply with strict JSON only: {"tool":"<name>","input":{...}} to call a tool, or {"answer":"<text>"} to answer directly. No markdown.`
  };
  const result = await complete({ provider, model, messages: [...messages, guard] });

  try {
    const parsed = JSON.parse(result.text.trim()) as Record<string, unknown>;
    if (typeof parsed.tool === 'string') {
      const match = tools.find(t => t.name === parsed.tool);
      if (match) {
        const input = parsed.input;
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
          throw badRequest('tool input must be an object');
        }
        return { usage: result.usage, tool: { name: match.name, input: input as Record<string, unknown>, pluginName: match.pluginName } };
      }
    }
    if (typeof parsed.answer === 'string') return { text: parsed.answer, usage: result.usage };
  } catch {
    /* fall through: model ignored the protocol */
  }
  return { text: result.text, usage: result.usage };
}
