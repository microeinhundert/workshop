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

async function rejectedUrl(t, download_url) {
  const f = studio(t);
  const draft = await f.tool('compose_create');
  const response = await f.call('compose_attach_image', {
    draft_id: draft.id,
    role: 'scene',
    file: { ...imageFile(), download_url },
  });
  return { f, response, log: JSON.parse(console.warn.mock.calls[0].arguments[0]) };
}

describe('Attachment URL rejection diagnostics', () => {
  it('records only the rejected HTTP hostname', async (t) => {
    const { log } = await rejectedUrl(
      t,
      'https://unknown.example/private-photo?signature=secret',
    );
    assert.equal(log.download_host, 'unknown.example');
  });

  for (const [reason, url] of [
    ['untrusted_host', 'https://unknown.example/photo?signature=secret'],
    ['non_https_url', 'http://files.oaiusercontent.com/photo?signature=secret'],
    ['embedded_credentials', 'https://private:secret@files.oaiusercontent.com/photo'],
    ['nonstandard_port', 'https://files.oaiusercontent.com:444/photo'],
    ['url_fragment', 'https://files.oaiusercontent.com/photo#secret'],
  ]) {
    it(`reports the specific ${reason} rejection`, async (t) => {
      const { response } = await rejectedUrl(t, url);
      assert.equal(response.structuredContent.error.url_rejection, reason);
    });
  }

  it('omits file pointers from non-HTTP hostname diagnostics', async (t) => {
    const { log } = await rejectedUrl(t, 'sediment://file-secret');
    assert.equal(log.download_host, null);
  });

  it('keeps signed URL secrets out of the failure response and logs', async (t) => {
    const { response, log } = await rejectedUrl(
      t,
      'https://private:password@unknown.example/private-photo?signature=secret#fragment',
    );
    assert.doesNotMatch(
      JSON.stringify({ response, log }),
      /password|private-photo|signature|secret|fragment/,
    );
  });

  it('rejects an unsupported host before fetching it', async (t) => {
    const { f } = await rejectedUrl(t, 'https://unknown.example/photo');
    assert.equal(f.fetch.mock.callCount(), 0);
  });
});
