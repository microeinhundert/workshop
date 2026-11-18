import { describe, expect, it } from 'vite-plus/test';

import { png } from './helpers/images.ts';
import { studio } from './helpers/studio.ts';

interface ContentBlock {
  type: string;
  uri?: string;
}

const PRIVATE_ROUTES = ['results', 'image'];

const largeResult = () => {
  return png({ compression: 0, height: 1024, width: 1024 });
};

const hasBlock = (content: ContentBlock[], type: string) => {
  return content.some((block) => {
    return block.type === type;
  });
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
    expect('data' in (await fixture.tool('compose_poll', ref)).result).toBe(false);
  });

  it('keeps an HTTP polling response small for a multi-megabyte image', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(JSON.stringify(await fixture.tool('compose_poll', ref)).length).toBeLessThan(1000);
  });

  it('keeps an MCP polling response small for a multi-megabyte image', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(JSON.stringify(await fixture.call('compose_poll', ref)).length).toBeLessThan(3000);
  });

  it('does not return inline image blocks while polling', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect(hasBlock((await fixture.call('compose_poll', ref)).content, 'image')).toBe(false);
  });

  it('provides a resource link for a completed image', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect(hasBlock((await fixture.call('compose_result', ref)).content, 'resource_link')).toBe(true);
  });

  it('keeps a completed-image MCP response bounded', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    expect(JSON.stringify(await fixture.call('compose_result', ref)).length).toBeLessThan(3000);
  });

  it('returns bounded chunks for a large stored result', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    const chunk = await fixture.call('compose_result_chunk', { ...ref, offset: 0 });
    expect(JSON.stringify(chunk).length).toBeLessThan(68_000);
  });

  it('keeps encoded chunk data out of the text summary', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const chunk = await fixture.call('compose_result_chunk', { ...ref, offset: 0 });
    expect(chunk.content[0].text).not.toContain('"data":');
  });

  it('reconstructs the stored image from successive chunk offsets', async () => {
    const fixture = studio({ result: largeResult() });
    const { ref } = await fixture.completed();
    const recovered: Buffer[] = [];
    let offset = 0;
    while (offset < fixture.state.result.length) {
      const chunk = await fixture.call('compose_result_chunk', { ...ref, offset });
      const part = chunk.structuredContent;
      expect(part.next_offset, 'Recovery must advance to the next chunk').toBeGreaterThan(offset);
      recovered.push(Buffer.from(part.data, 'base64'));
      offset = part.next_offset;
    }
    expect(Buffer.concat(recovered)).toStrictEqual(Buffer.from(fixture.state.result));
  });

  it('does not submit a generation during chunk recovery', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.fetch.mockClear();
    await fixture.call('compose_result_chunk', { ...ref, offset: 0 });
    expect(fixture.requests('/flux-3-image')).toHaveLength(0);
  });

  it('rejects negative chunk offsets', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.api('compose_result_chunk', { ...ref, offset: -1 })).status).toBe(400);
  });

  it('streams the stored bytes to the signed-in owner', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(new Uint8Array(await response.arrayBuffer())).toStrictEqual(fixture.state.result);
  });

  it('denies image downloads to a different user', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
      user: 'bob',
    });
    expect(response.status).toBe(404);
  });
});

describe('Private Studio result viewer', () => {
  it('returns a stable Studio detail-page URL', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    expect((await fixture.tool('compose_result', ref)).result.view_url).toBe(`https://test.example/results/${ref.draft_id}/${ref.request_id}`);
  });

  it('links the MCP result to the HTML viewer', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const content: ContentBlock[] = (await fixture.call('compose_result', ref)).content;
    const link = content.find((item) => {
      return item.type === 'resource_link';
    });
    expect(link?.uri).toBe(`https://test.example/results/${ref.draft_id}/${ref.request_id}`);
  });

  it('serves the result page as HTML', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(response.headers.get('content-type')).toBe('text/html;charset=utf-8');
  });

  it('shows an inline preview for the selected generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(response.text()).resolves.toContain(`src="/image/${ref.draft_id}/${ref.request_id}?view=detail&amp;width=960"`);
  });

  it('offers a separate file download on the detail page', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(response.text()).resolves.toContain(`href="/download/${ref.draft_id}/${ref.request_id}"`);
  });

  it('keeps signed provider URLs out of the HTML', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    await expect(response.text()).resolves.not.toMatch(/delivery\.bfl|signature=|fetch_url/u);
  });

  it('prevents caching private detail pages', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(response.headers.get('cache-control')).toBe('private, no-store');
  });

  it('streams preview images inline', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/image/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(response.headers.get('content-disposition')).toMatch(/^inline;/u);
  });

  it('keeps explicit file downloads as attachments', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/download/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(response.headers.get('content-disposition')).toMatch(/^attachment;/u);
  });

  it.each(PRIVATE_ROUTES)('denies another user access to /%s', async (route) => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/${route}/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
      user: 'bob',
    });
    expect(response.status).toBe(404);
  });

  it.each(PRIVATE_ROUTES)('requires sign-in for /%s', async (route) => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    const response = await fixture.request(`/${route}/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
      user: null,
    });
    expect(response.status).toBe(401);
  });

  it('rejects a detail page for an unfinished generation', async () => {
    const fixture = studio();
    const { ref } = await fixture.submitted();
    const response = await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, {
      method: 'GET',
    });
    expect(response.status).toBe(409);
  });

  it('does not contact BFL when opening a stored result', async () => {
    const fixture = studio();
    const { ref } = await fixture.completed();
    fixture.fetch.mockClear();
    await fixture.request(`/results/${ref.draft_id}/${ref.request_id}`, { method: 'GET' });
    expect(fixture.fetch).not.toHaveBeenCalled();
  });
});
