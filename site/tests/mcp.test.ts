import { Array, Schema } from 'effect';
import { describe, expect, it, vi } from 'vite-plus/test';

import { imageFile } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';
import type { WireArguments } from './helpers/wire.ts';

/**
 * Parses one structured log line into its JSON fields.
 */
const decodeLog = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Record(Schema.String, Schema.Json)));

/**
 * Encodes captured values as JSON text, so tests can search everything that was logged or returned.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Unknown));

/**
 * Reads the calls captured by the fixture's console spy; spying again returns that same spy.
 */
const consoleCalls = (level: 'info' | 'warn') => {
  return vi.spyOn(console, level).mock.calls;
};

/**
 * First structured warning the Worker logged.
 */
const firstWarning = () => {
  return decodeLog(consoleCalls('warn')[0][0]);
};

/**
 * Attaches a scene through MCP from the given native file fields, and returns the fixture and response.
 */
const attachThroughMcp = async (file?: WireArguments) => {
  const fixture = studio();
  const draft = await fixture.tool('compose_create');
  const response = await fixture.call('compose_attach_image', { draft_id: draft.id, file, role: 'scene' });

  return { fixture, response };
};

/**
 * Attachment whose file host refuses access.
 */
const forbiddenAttachment = async () => {
  const fixture = studio();
  const draft = await fixture.tool('compose_create');
  fixture.fetch.mockResolvedValue(new Response(null, { status: 403 }));
  await fixture.call('compose_attach_image', { draft_id: draft.id, file: imageFile(), role: 'scene' });
};

/**
 * Attaches a file from a URL the Studio must reject, returning the response and its warning log.
 */
const rejectedUrl = async (downloadUrl: string) => {
  const attempt = await attachThroughMcp({ ...imageFile(), download_url: downloadUrl });

  return { ...attempt, log: firstWarning() };
};

describe('MCP transport', () => {
  it('exposes the tool list through JSON-RPC', async () => {
    expect((await studio().rpc('tools/list')).result.tools.length).toBeGreaterThan(0);
  });

  it('does not expose custom UI resources', async () => {
    expect((await studio().rpc('resources/list')).result.resources).toStrictEqual([]);
  });

  it('rejects calls to the retired upload tool', async () => {
    const response = await studio().call('compose_upload');
    expect(response.isError).toBe(true);
    expect(response.content[0].text).toMatch(/Unknown tool/u);
  });

  it('does not make network requests for the retired upload tool', async () => {
    const fixture = studio();
    await fixture.call('compose_upload');
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('reports a missing native file input with an actionable code', async () => {
    const { response } = await attachThroughMcp();
    expect(response.structuredContent.error.code).toBe('ATTACHMENT_FILE_INPUT_REQUIRED');
  });

  it('does not recommend retrying a missing file binding', async () => {
    const { response } = await attachThroughMcp();
    expect(response.structuredContent.error.retryable).toBe(false);
  });

  it('records the upstream HTTP status in upload failure logs', async () => {
    await forbiddenAttachment();
    expect(firstWarning()).toStrictEqual({ code: 'ATTACHMENT_HTTP_ERROR', event: 'compose_attachment_failed', http_status: 403, stage: 'download' });
  });

  it('keeps file URLs and IDs out of upload diagnostics', async () => {
    await forbiddenAttachment();
    expect(encodeJson(Array.appendAll(consoleCalls('info'), consoleCalls('warn')))).not.toMatch(/test-private|file-scene|oaiusercontent/u);
  });
});

describe('Attachment URL rejection diagnostics', () => {
  it('records only the rejected HTTP hostname', async () => {
    const { log } = await rejectedUrl('https://unknown.example/private-photo?signature=secret');
    expect(log.download_host).toBe('unknown.example');
  });

  it.each([
    ['untrusted_host', 'https://unknown.example/photo?signature=secret'],
    ['non_https_url', 'http://files.oaiusercontent.com/photo?signature=secret'],
    ['embedded_credentials', 'https://private:secret@files.oaiusercontent.com/photo'],
    ['nonstandard_port', 'https://files.oaiusercontent.com:444/photo'],
    ['url_fragment', 'https://files.oaiusercontent.com/photo#secret'],
  ])('reports the specific %s rejection', async (reason, url) => {
    const { response } = await rejectedUrl(url);
    expect(response.structuredContent.error.url_rejection).toBe(reason);
  });

  it('omits file pointers from non-HTTP hostname diagnostics', async () => {
    const { log } = await rejectedUrl('sediment://file-secret');
    expect(log.download_host).toBeNull();
  });

  it('keeps signed URL secrets out of the failure response and logs', async () => {
    const { log, response } = await rejectedUrl('https://private:password@unknown.example/private-photo?signature=secret#fragment');
    expect(encodeJson({ log, response })).not.toMatch(/password|private-photo|signature|secret|fragment/u);
  });

  it('rejects an unsupported host before fetching it', async () => {
    const { fixture } = await rejectedUrl('https://unknown.example/photo');
    expect(fixture.fetch).not.toHaveBeenCalled();
  });
});
