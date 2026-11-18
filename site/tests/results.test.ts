import { Array, Bytes, Result, Schema, String } from 'effect';
import { Base64 } from 'effect/encoding';
import { describe, expect, it } from 'vite-plus/test';

import { generationPath, viewUrl, type WireRef } from './helpers/addresses.ts';
import { png } from './helpers/images.ts';
import { type Studio, studio } from './helpers/studio.ts';

/**
 * One block of MCP tool content.
 */
interface ContentBlock {
  readonly type: string;
  readonly uri?: string;
}

/**
 * Routes that expose a generation's image privately.
 */
const PRIVATE_ROUTES = ['results', 'image'];

/**
 * Encodes a tool response as the JSON text the client receives.
 */
const encodeJson = Schema.encodeSync(Schema.fromJsonString(Schema.Json));

/**
 * Size of a tool response on the wire, in JSON characters.
 */
const encodedLength = (response: Schema.Json) => {
  return String.length(encodeJson(response));
};

/**
 * Multi-megabyte uncompressed result image.
 */
const largeResult = () => {
  return png({ compression: 0, height: 1024, width: 1024 });
};

/**
 * Content blocks of one type.
 */
const blocksOf = (content: readonly ContentBlock[], type: string) => {
  return Array.filter(content, (block) => {
    return block.type === type;
  });
};

/**
 * Completes a generation and opens one of its pages as the given user.
 */
const completedPage = async (route: string, user?: null | string) => {
  const fixture = studio();
  const { ref } = await fixture.completed();

  return await fixture.get(generationPath(route, ref), { user });
};

/**
 * Reads the stored result from an offset to its end through successive MCP chunk calls.
 */
const readChunks = async (fixture: Studio, ref: WireRef, offset: number): Promise<readonly Uint8Array[]> => {
  if (offset >= fixture.state.result.length) {
    return [];
  }

  const part = (await fixture.call('compose_result_chunk', { ...ref, offset })).structuredContent;
  expect(part.next_offset, 'Recovery must advance to the next chunk').toBeGreaterThan(offset);

  return [Result.getOrThrow(Base64.decode(part.data)), ...(await readChunks(fixture, ref, part.next_offset))];
};

/**
 * Reads a large stored result back through successive MCP chunk calls.
 */
const recoverInChunks = async (fixture: Studio, ref: WireRef) => {
  return Bytes.concat(await readChunks(fixture, ref, 0));
};

describe('Result delivery', () => {
  it('reports the cached result size', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_result', ref)).result.size_bytes).toBe(fixture.state.result.length);
  });

  it('keeps image bytes out of polling descriptors', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_poll', ref)).result).not.toHaveProperty('data');
  });

  it('keeps an HTTP polling response small for a multi-megabyte image', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(encodedLength(await fixture.tool('compose_poll', ref))).toBeLessThan(1000);
  });

  it('keeps an MCP polling response small for a multi-megabyte image', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(encodedLength(await fixture.call('compose_poll', ref))).toBeLessThan(3000);
  });

  it('does not return inline image blocks while polling', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect(blocksOf((await fixture.call('compose_poll', ref)).content, 'image')).toStrictEqual([]);
  });

  it('provides a resource link for a completed image', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect(blocksOf((await fixture.call('compose_result', ref)).content, 'resource_link')).not.toStrictEqual([]);
  });

  it('keeps a completed-image MCP response bounded', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(encodedLength(await fixture.call('compose_result', ref))).toBeLessThan(3000);
  });

  it('returns bounded chunks for a large stored result', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(encodedLength(await fixture.call('compose_result_chunk', { ...ref, offset: 0 }))).toBeLessThan(68_000);
  });

  it('keeps encoded chunk data out of the text summary', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.call('compose_result_chunk', { ...ref, offset: 0 })).content[0].text).not.toContain('"data":');
  });

  it('reconstructs the stored image from successive chunk offsets', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    await expect(recoverInChunks(fixture, ref)).resolves.toStrictEqual(fixture.state.result);
  });

  it('does not submit a generation during chunk recovery', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await fixture.call('compose_result_chunk', { ...ref, offset: 0 });
    expect(fixture.submissions()).toHaveLength(1);
  });

  it('rejects negative chunk offsets', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.api('compose_result_chunk', { ...ref, offset: -1 })).status).toBe(400);
  });

  it('streams the stored bytes to the signed-in owner', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.get(generationPath('download', ref));
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(fixture.state.result);
  });

  it('denies image downloads to a different user', async () => {
    expect((await completedPage('download', 'bob')).status).toBe(404);
  });
});

describe('Private Studio result viewer', () => {
  it('returns a stable Studio detail-page URL', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_result', ref)).result.view_url).toBe(viewUrl(ref));
  });

  it('links the MCP result to the HTML viewer', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const [link] = blocksOf((await fixture.call('compose_result', ref)).content, 'resource_link');
    expect(link?.uri).toBe(viewUrl(ref));
  });

  it('serves the result page as HTML', async () => {
    expect((await completedPage('results')).headers.get('content-type')).toBe('text/html;charset=utf-8');
  });

  it('shows an inline preview for the selected generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await expect((await fixture.get(generationPath('results', ref))).text()).resolves.toContain(`src="${generationPath('image', ref)}?view=detail&amp;width=960"`);
  });

  it('offers a separate file download on the detail page', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    await expect((await fixture.get(generationPath('results', ref))).text()).resolves.toContain(`href="${generationPath('download', ref)}"`);
  });

  it('keeps signed provider URLs out of the HTML', async () => {
    await expect((await completedPage('results')).text()).resolves.not.toMatch(/delivery\.bfl|signature=|fetch_url/u);
  });

  it('prevents caching private detail pages', async () => {
    expect((await completedPage('results')).headers.get('cache-control')).toBe('private, no-store');
  });

  it('streams preview images inline', async () => {
    expect((await completedPage('image')).headers.get('content-disposition')).toMatch(/^inline;/u);
  });

  it('keeps explicit file downloads as attachments', async () => {
    expect((await completedPage('download')).headers.get('content-disposition')).toMatch(/^attachment;/u);
  });

  it.each(PRIVATE_ROUTES)('denies another user access to /%s', async (route) => {
    expect((await completedPage(route, 'bob')).status).toBe(404);
  });

  it.each(PRIVATE_ROUTES)('requires sign-in for /%s', async (route) => {
    expect((await completedPage(route, null)).status).toBe(401);
  });

  it('rejects a detail page for an unfinished generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    expect((await fixture.get(generationPath('results', ref))).status).toBe(409);
  });

  it('does not contact BFL when opening a stored result', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.fetch.mockClear();
    await fixture.get(generationPath('results', ref));
    expect(fixture.fetch).not.toHaveBeenCalled();
  });
});
