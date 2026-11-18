import { run } from './helpers/effects.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { studio } from './helpers/studio.mjs';
import { caption } from './helpers/images.mjs';
import { BflImageGenerator } from '../worker/adapters/outbound/bfl-generator.ts';
import { BflError } from '../worker/adapters/outbound/errors.ts';
import { ValidationError } from '../worker/domain/errors.ts';
import { toolList } from '../worker/adapters/inbound/tool-contracts.ts';

const classes = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'];
async function submitted(t, resolution = '4k') {
  const f = studio(t);
  const { draft, ref } = await f.prepared();
  await f.tool('compose_update', { draft_id: draft.id, resolution });
  await f.tool('compose_generate', ref);
  return { f, draft, ref };
}
async function completed(t, resolution = '4k') {
  const context = await submitted(t, resolution);
  context.f.state.ready = true;
  await context.f.tool('compose_poll', context.ref);
  return context;
}

describe('Resolution overrides', () => {
  it('defaults a new draft to 2k', async (t) => {
    assert.equal((await studio(t).tool('compose_create')).resolution, '2k');
  });

  it('persists a requested resolution on the draft', async (t) => {
    const f = studio(t);
    const { draft } = await f.prepared();
    await f.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    assert.equal(
      (await f.tool('compose_read', { draft_id: draft.id })).resolution,
      '4k',
    );
  });

  for (const resolution of classes) {
    it(`sends the requested ${resolution} class to BFL`, async (t) => {
      const { f } = await submitted(t, resolution);
      const request = f.requests('/flux-3-image')[0];
      assert.equal(JSON.parse(request.arguments[1].body).resolution, resolution);
    });
  }

  for (const resolution of ['8k', '', null, 4096, { width: 4096 }]) {
    it(`rejects the unsupported resolution ${JSON.stringify(resolution)}`, async (t) => {
      const f = studio(t);
      const { draft } = await f.prepared();
      assert.equal(
        (await f.api('compose_update', { draft_id: draft.id, resolution })).status,
        400,
      );
    });
  }

  it('keeps the prior resolution after an invalid update', async (t) => {
    const f = studio(t);
    const { draft } = await f.prepared();
    await f.api('compose_update', { draft_id: draft.id, resolution: '8k' });
    assert.equal(
      (await f.tool('compose_read', { draft_id: draft.id })).resolution,
      '2k',
    );
  });

  it('does not contact BFL while updating resolution', async (t) => {
    const f = studio(t);
    const { draft } = await f.prepared();
    f.fetch.mock.resetCalls();
    await f.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
    assert.equal(f.fetch.mock.callCount(), 0);
  });

  it('does not treat resolution-like image content as an output setting', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.prepared();
    await f.tool('compose_update', {
      draft_id: draft.id,
      prompt: caption + ' The coat has a printed label reading 4K.',
    });
    await f.tool('compose_generate', ref);
    assert.equal(
      JSON.parse(f.requests('/flux-3-image')[0].arguments[1].body).resolution,
      '2k',
    );
  });

  it('preserves the legacy 2k default when the draft has no resolution field', async (t) => {
    const f = studio(t);
    const { draft, ref } = await f.prepared();
    const key = `users/alice/drafts/${draft.id}`;
    const saved = await (await f.bucket.get(key)).json();
    delete saved.resolution;
    await f.bucket.put(key, JSON.stringify(saved));
    assert.equal((await f.tool('compose_generate', ref)).resolution, '2k');
  });

  it('retains the submitted class in the immutable generation snapshot', async (t) => {
    const { f, draft, ref } = await submitted(t);
    await f.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    const saved = await (
      await f.bucket.get(`users/alice/jobs/${draft.id}/${ref.request_id}`)
    ).json();
    assert.equal(saved.input.resolution, '4k');
  });

  it('does not submit again when a repeated request has a changed draft resolution', async (t) => {
    const { f, draft, ref } = await submitted(t);
    await f.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    await f.tool('compose_generate', ref);
    assert.equal(f.requests('/flux-3-image').length, 1);
  });

  it('reports the submitted resolution in completed result metadata', async (t) => {
    const { f, ref } = await completed(t);
    assert.equal((await f.tool('compose_result', ref)).resolution, '4k');
  });

  it('reports the submitted resolution in version history', async (t) => {
    const { f, draft } = await completed(t);
    assert.equal(
      (await f.tool('compose_history', { draft_id: draft.id })).generations[0]
        .resolution,
      '4k',
    );
  });

  it('inherits the selected version’s resolution for a fresh follow-up', async (t) => {
    const { f, draft, ref } = await completed(t);
    await f.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    const child = await f.tool('compose_edit', {
      draft_id: draft.id,
      source_request_id: ref.request_id,
      instruction: 'Change the hairstyle',
    });
    assert.equal(child.resolution, '4k');
  });

  it('allows overriding resolution for a fresh version', async (t) => {
    const { f, draft, ref } = await completed(t);
    const child = await f.tool('compose_edit', {
      draft_id: draft.id,
      source_request_id: ref.request_id,
      instruction: 'Render at 1k',
    });
    await f.tool('compose_update', {
      draft_id: child.id,
      prompt: caption,
      resolution: '1k',
    });
    await f.tool('compose_generate', {
      draft_id: child.id,
      request_id: 'resolution-version',
    });
    assert.equal(
      JSON.parse(f.requests('/flux-3-image').at(-1).arguments[1].body).resolution,
      '1k',
    );
  });

  it('rejects an invalid adapter request with a custom validation error', async (t) => {
    const fetch = t.mock.fn();
    await assert.rejects(
      run(
        new BflImageGenerator(fetch).submit(
          { prompt: caption, images: {}, resolution: '8k' },
          'test-key',
        ),
      ),
      ValidationError,
    );
  });

  it('rejects an invalid adapter resolution before a paid request', async (t) => {
    const fetch = t.mock.fn();
    await assert.rejects(
      run(
        new BflImageGenerator(fetch).submit(
          { prompt: caption, images: {}, resolution: '8k' },
          'test-key',
        ),
      ),
    );
    assert.equal(fetch.mock.callCount(), 0);
  });

  it('exposes the supported resolution classes to MCP', () => {
    const update = toolList().find((tool) => tool.name === 'compose_update');
    assert.deepEqual(update.inputSchema.properties.resolution.enum, classes);
  });

  it('keeps resolution optional in the existing update contract', () => {
    const update = toolList().find((tool) => tool.name === 'compose_update');
    assert.ok(!update.inputSchema.required.includes('resolution'));
  });
});

describe('Bounded high-resolution result downloads', () => {
  it('reports a missing result body through the provider error class', async (t) => {
    const fetch = t.mock.fn(
      async () => new Response(null, { headers: { 'content-type': 'image/png' } }),
    );
    await assert.rejects(
      run(new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png')),
      BflError,
    );
  });

  it('rejects an oversized declared result before reading its body', async (t) => {
    const read = t.mock.fn(() => {
      throw new Error('Body must not be read');
    });
    const response = new Response(new Uint8Array([1]), {
      headers: {
        'content-type': 'image/png',
        'content-length': String(48 * 1024 * 1024 + 1),
      },
    });
    t.mock.method(response.body, 'getReader', read);
    const fetch = t.mock.fn(async () => response);
    await assert.rejects(
      run(new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png')),
      /Result too large/,
    );
  });

  it('cancels an oversized streamed result even with a false content length', async (t) => {
    const chunk = new Uint8Array(16 * 1024 * 1024);
    const cancel = t.mock.fn();
    const body = new ReadableStream({
      start(controller) {
        for (let n = 0; n < 3; n++) controller.enqueue(chunk);
        controller.enqueue(new Uint8Array([1]));
      },
      cancel,
    });
    const fetch = t.mock.fn(
      async () =>
        new Response(body, {
          headers: { 'content-type': 'image/png', 'content-length': '1' },
        }),
    );
    await assert.rejects(
      run(new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png')),
    );
    assert.equal(cancel.mock.callCount(), 1);
  });

  it('retains all bytes of a larger valid result', async (t) => {
    const chunk = new Uint8Array(25 * 1024 * 1024);
    chunk[chunk.length - 1] = 99;
    const fetch = t.mock.fn(
      async () => new Response(chunk, { headers: { 'content-type': 'image/png' } }),
    );
    const image = await run(
      new BflImageGenerator(fetch).download('https://delivery.bfl.ai/result.png'),
    );
    assert.equal(image.data.at(-1), 99);
  });
});
