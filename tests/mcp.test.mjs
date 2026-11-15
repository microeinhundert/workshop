import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { imageFile } from './helpers/images.mjs';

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

  it('reports a missing native file input with an actionable code', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    const response = await f.call('compose_attach_image', {
      draft_id: draft.id,
      role: 'scene',
    });
    assert.equal(
      response.structuredContent.error.code,
      'ATTACHMENT_FILE_INPUT_REQUIRED',
    );
  });

  it('does not recommend retrying a missing file binding', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    const response = await f.call('compose_attach_image', {
      draft_id: draft.id,
      role: 'scene',
    });
    assert.equal(response.structuredContent.error.retryable, false);
  });

  it('records the upstream HTTP status in upload failure logs', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    f.fetch.mock.mockImplementation(async () => new Response(null, { status: 403 }));
    await f.call('compose_attach_image', {
      draft_id: draft.id,
      role: 'scene',
      file: imageFile(),
    });
    assert.deepEqual(JSON.parse(console.warn.mock.calls[0].arguments[0]), {
      event: 'compose_attachment_failed',
      code: 'ATTACHMENT_HTTP_ERROR',
      stage: 'download',
      http_status: 403,
    });
  });

  it('keeps file URLs and IDs out of upload diagnostics', async (t) => {
    const f = studio(t);
    const draft = await f.tool('compose_create');
    f.fetch.mock.mockImplementation(async () => new Response(null, { status: 403 }));
    const file = imageFile();
    await f.call('compose_attach_image', { draft_id: draft.id, role: 'scene', file });
    const logs = JSON.stringify([
      ...console.info.mock.calls,
      ...console.warn.mock.calls,
    ]);
    assert.doesNotMatch(logs, /test-private|file-scene|oaiusercontent/);
  });
});
