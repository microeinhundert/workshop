import { describe, expect, it, vi } from 'vite-plus/test';

import { toolList } from '@/app/mcp/tool-contracts';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import type { Fetcher } from '@/shared/api/http-client';
import { ValidationError } from '@/shared/model/domain-errors';
import { BflError } from '@/shared/model/errors';

import { run } from './helpers/effects.ts';
import { caption } from './helpers/images.ts';
import { type CapturedRequest, studio } from './helpers/studio.ts';

const CLASSES = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'];

const RESULT_URL = 'https://delivery.bfl.ai/result.png';

const submitted = async (resolution = '4k') => {
  const fixture = studio();
  const { draft, ref } = await fixture.prepared();
  await fixture.tool('compose_update', { draft_id: draft.id, resolution });
  await fixture.tool('compose_generate', ref);
  return { draft, fixture, ref };
};

const completed = async (resolution = '4k') => {
  const context = await submitted(resolution);
  context.fixture.state.ready = true;
  await context.fixture.tool('compose_poll', context.ref);
  return context;
};

const submittedResolution = (request: CapturedRequest | undefined) => {
  return JSON.parse(request?.init?.body as string).resolution;
};

/** Provider fetch stub that creates a fresh response for every call. */
const fetchReturning = (response: () => Response) => {
  return vi.fn<Fetcher>(async () => {
    return await Promise.resolve(response());
  });
};

const updateContract = () => {
  return toolList().find((tool) => {
    return tool.name === 'compose_update';
  }) as any;
};

describe('Resolution overrides', () => {
  it('defaults a new draft to 2k', async () => {
    expect((await studio().tool('compose_create')).resolution).toBe('2k');
  });

  it('persists a requested resolution on the draft', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
  });

  it.each(CLASSES)('sends the requested %s class to BFL', async (resolution) => {
    const { fixture } = await submitted(resolution);
    expect(submittedResolution(fixture.requests('/flux-3-image')[0])).toBe(resolution);
  });

  it.each<unknown>(['8k', '', null, 4096, { width: 4096 }])('rejects the unsupported resolution %j', async (resolution) => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    expect((await fixture.api('compose_update', { draft_id: draft.id, resolution })).status).toBe(400);
  });

  it('keeps the prior resolution after an invalid update', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    await fixture.api('compose_update', { draft_id: draft.id, resolution: '8k' });
    expect((await fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('2k');
  });

  it('does not contact BFL while updating resolution', async () => {
    const fixture = studio();
    const { draft } = await fixture.prepared();
    fixture.fetch.mockClear();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    expect(fixture.fetch).not.toHaveBeenCalled();
  });

  it('does not treat resolution-like image content as an output setting', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    await fixture.tool('compose_update', {
      draft_id: draft.id,
      prompt: `${caption} The coat has a printed label reading 4K.`,
    });
    await fixture.tool('compose_generate', ref);
    expect(submittedResolution(fixture.requests('/flux-3-image')[0])).toBe('2k');
  });

  it('preserves the legacy 2k default when the draft has no resolution field', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    const key = `users/alice/drafts/${draft.id}`;
    const saved = (await (await fixture.bucket.get(key))?.json()) as Record<string, unknown>;
    delete saved.resolution;
    await fixture.bucket.put(key, JSON.stringify(saved));
    expect((await fixture.tool('compose_generate', ref)).resolution).toBe('2k');
  });

  it('retains the submitted class in the immutable generation snapshot', async () => {
    const { draft, fixture, ref } = await submitted();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    const saved = (await (await fixture.bucket.get(`users/alice/jobs/${draft.id}/${ref.request_id}`))?.json()) as any;
    expect(saved.input.resolution).toBe('4k');
  });

  it('does not submit again when a repeated request has a changed draft resolution', async () => {
    const { draft, fixture, ref } = await submitted();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    await fixture.tool('compose_generate', ref);
    expect(fixture.requests('/flux-3-image')).toHaveLength(1);
  });

  it('reports the submitted resolution in completed result metadata', async () => {
    const { fixture, ref } = await completed();
    expect((await fixture.tool('compose_result', ref)).resolution).toBe('4k');
  });

  it('reports the submitted resolution in version history', async () => {
    const { draft, fixture } = await completed();
    expect((await fixture.tool('compose_history', { draft_id: draft.id })).generations[0].resolution).toBe('4k');
  });

  it('inherits the selected version’s resolution for a fresh follow-up', async () => {
    const { draft, fixture, ref } = await completed();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    const child = await fixture.tool('compose_edit', {
      draft_id: draft.id,
      instruction: 'Change the hairstyle',
      source_request_id: ref.request_id,
    });
    expect(child.resolution).toBe('4k');
  });

  it('allows overriding resolution for a fresh version', async () => {
    const { draft, fixture, ref } = await completed();
    const child = await fixture.tool('compose_edit', {
      draft_id: draft.id,
      instruction: 'Render at 1k',
      source_request_id: ref.request_id,
    });
    await fixture.tool('compose_update', {
      draft_id: child.id,
      prompt: caption,
      resolution: '1k',
    });
    await fixture.tool('compose_generate', {
      draft_id: child.id,
      request_id: 'resolution-version',
    });
    expect(submittedResolution(fixture.requests('/flux-3-image').at(-1))).toBe('1k');
  });

  it('rejects an invalid adapter request with a custom validation error', async () => {
    const fetch = vi.fn<Fetcher>();
    await expect(run(new BflImageGenerator(fetch).submit({ images: {}, prompt: caption, resolution: '8k' }, 'test-key'))).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects an invalid adapter resolution before a paid request', async () => {
    const fetch = vi.fn<Fetcher>();
    await expect(run(new BflImageGenerator(fetch).submit({ images: {}, prompt: caption, resolution: '8k' }, 'test-key'))).rejects.toBeInstanceOf(Error);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('exposes the supported resolution classes to MCP', () => {
    expect(updateContract().inputSchema.properties.resolution.enum).toStrictEqual(CLASSES);
  });

  it('keeps resolution optional in the existing update contract', () => {
    expect(updateContract().inputSchema.required).not.toContain('resolution');
  });
});

describe('Bounded high-resolution result downloads', () => {
  it('reports a missing result body through the provider error class', async () => {
    const fetch = fetchReturning(() => {
      return new Response(null, { headers: { 'content-type': 'image/png' } });
    });
    await expect(run(new BflImageGenerator(fetch).download(RESULT_URL))).rejects.toBeInstanceOf(BflError);
  });

  it('rejects an oversized declared result before reading its body', async () => {
    const read = vi.fn<() => ReadableStreamDefaultReader<Uint8Array>>(() => {
      throw new Error('Body must not be read');
    });
    const response = new Response(new Uint8Array([1]), {
      headers: {
        'content-length': String(48 * 1024 * 1024 + 1),
        'content-type': 'image/png',
      },
    });
    vi.spyOn(response.body as ReadableStream<Uint8Array>, 'getReader').mockImplementation(read);
    const fetch = fetchReturning(() => {
      return response;
    });
    await expect(run(new BflImageGenerator(fetch).download(RESULT_URL))).rejects.toThrow(/Result too large/u);
  });

  it('cancels an oversized streamed result even with a false content length', async () => {
    const chunk = new Uint8Array(16 * 1024 * 1024);
    const cancel = vi.fn<() => void>();
    const body = new ReadableStream({
      cancel,
      start: (controller) => {
        for (let index = 0; index < 3; index++) {
          controller.enqueue(chunk);
        }
        controller.enqueue(new Uint8Array([1]));
      },
    });
    const fetch = fetchReturning(() => {
      return new Response(body, {
        headers: { 'content-length': '1', 'content-type': 'image/png' },
      });
    });
    await expect(run(new BflImageGenerator(fetch).download(RESULT_URL))).rejects.toBeInstanceOf(Error);
    // oxlint-disable-next-line vitest/prefer-called-once -- conflicts with the enabled vitest/prefer-called-times rule
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('retains all bytes of a larger valid result', async () => {
    const chunk = new Uint8Array(25 * 1024 * 1024);
    chunk[chunk.length - 1] = 99;
    const fetch = fetchReturning(() => {
      return new Response(chunk, { headers: { 'content-type': 'image/png' } });
    });
    const image = await run(new BflImageGenerator(fetch).download(RESULT_URL));
    expect(image.data.at(-1)).toBe(99);
  });
});
