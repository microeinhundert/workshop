import assert from 'node:assert/strict';

import { test } from 'vite-plus/test';

import site from '../src/site.mjs';
test('private MCP discovery, tool calls and in-chat view', async () => {
  const request = (path, options) => site.fetch(new Request('https://localhost/' + path, options), {});
  const call = async (method, params) => (await request('mcp', { method: 'POST', headers: { 'oai-authenticated-user-id': 'lee' }, body: JSON.stringify({ id: 1, method, params }) })).json();
  assert.equal((await request('mcp', { method: 'POST' })).status, 401);
  assert.equal((await request('x')).status, 404);
  assert.match(await (await request('')).text(), /Dayroll/);
  assert.ok((await call('server/discover')).result.capabilities.tools);
  assert.ok((await call('initialize', { protocolVersion: '2025-11-25' })).result.serverInfo);
  assert.ok((await call('ping')).result);
  assert.equal((await call('tools/list')).result.tools.length, 6);
  const { uri } = (await call('resources/list')).result.resources[0];
  assert.match((await call('resources/read', { uri })).result.contents[0].text, /Dayroll/);
  assert.ok((await call('tools/call', { name: 'missing' })).error);
  assert.ok((await call('tools/call', { name: 'dayroll_show', arguments: { title: 'Look' } })).result.structuredContent);
  assert.ok((await call('tools/call', { name: 'dayroll_read' })).result.isError);
  assert.ok((await call('tools/call', { name: 'dayroll_profiles' })).error);
  assert.equal((await request('mcp', { method: 'POST', headers: { 'oai-authenticated-user-id': 'lee' }, body: '{"method":"notifications/initialized"}' })).status, 202);
});
