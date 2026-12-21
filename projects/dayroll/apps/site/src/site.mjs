import { resource, tools } from './catalog.mjs';
import html from './sheet.html?raw';
import { execute } from './store.mjs';
const json = (value) => Response.json(value, { headers: { 'cache-control': 'private, no-store' } });
async function rpc(db, owner, { method, params = {} }) {
  const capabilities = { tools: {}, resources: {} };
  if (method === 'server/discover') return { supportedVersions: ['2026-07-28'], capabilities };
  if (method === 'initialize') return { protocolVersion: params.protocolVersion, serverInfo: { name: 'Dayroll', version: '1.0.0' }, capabilities };
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools };
  if (method === 'resources/list') return { resources: [resource] };
  if (method === 'resources/read' && params.uri === resource.uri) return { contents: [{ ...resource, text: html }] };
  if (method !== 'tools/call' || !tools.some((t) => t.name === params.name)) return null;
  const args = params.arguments ?? {};
  const data = params.name === 'dayroll_show' ? args : await execute(db, owner, params.name, args);
  return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: Array.isArray(data) ? { profiles: data } : data, isError: Boolean(data.error) };
}
export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/' && req.method === 'GET') return new Response(html, { headers: { 'content-type': 'text/html;charset=utf-8', 'referrer-policy': 'no-referrer' } });
    if (path !== '/mcp' || req.method !== 'POST') return new Response(null, { status: 404 });
    const owner = req.headers.get('oai-authenticated-user-id');
    if (!owner) return new Response(null, { status: 401 });
    let id = null;
    try {
      const call = await req.json();
      id = call.id ?? null;
      if (call.method?.startsWith('notifications/')) return new Response(null, { status: 202 });
      const result = await rpc(env.DB, owner, call);
      return json({ jsonrpc: '2.0', id, ...(result ? { result } : { error: { code: -32601, message: 'Unknown operation' } }) });
    } catch {
      return json({ jsonrpc: '2.0', id, error: { code: -32603, message: 'Unable to process request. Check the input and reload before retrying.' } });
    }
  },
};
