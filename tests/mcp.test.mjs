import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';

describe('MCP transport', () => {
  it('exposes the tool list through JSON-RPC', async (t) => {
    const f = studio(t);
    const response = await f.rpc('tools/list');
    assert.ok(response.result.tools.length > 0);
  });

  it('does not expose custom UI resources', async (t) => {
    const f = studio(t);
    assert.deepEqual((await f.rpc('resources/list')).result.resources, []);
  });

  it('rejects calls to the retired upload tool', async (t) => {
    const f = studio(t);
    const response = await f.call('compose_upload');
    assert.equal(response.isError, true);
    assert.match(response.content[0].text, /Unknown tool/);
  });

  it('does not make network requests for the retired upload tool', async (t) => {
    const f = studio(t);
    await f.call('compose_upload');
    assert.equal(f.fetch.mock.callCount(), 0);
  });
});
