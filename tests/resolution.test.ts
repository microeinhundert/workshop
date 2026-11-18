import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, strictEqual } from '@effect/vitest/utils';
import { Array, Bytes, Effect, MutableRef, Option, Struct } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import type { Fetcher } from '@/shared/api/http-client';
import { ValidationError } from '@/shared/model/domain-errors';
import { BflError } from '@/shared/model/errors';

import { draftKey, jobKey } from './helpers/addresses.ts';
import { reviseJson, storedJson } from './helpers/bucket.ts';
import { CAPTION } from './helpers/images.ts';
import { imageResponse, respondWith } from './helpers/provider.ts';
import { studio } from './helpers/studio.ts';
import { toolContract } from './helpers/tool-contracts.ts';
import type { WireValue } from './helpers/wire.ts';

/**
 * Every resolution class BFL accepts.
 */
const CLASSES = ['768sq', '1k', '1.5k', '2k', '4k', 'match_input'];

/**
 * Delivery URL the download tests fetch.
 */
const RESULT_URL = 'https://delivery.bfl.ai/result.png';

/**
 * Largest result the adapter accepts, in bytes.
 */
const RESULT_LIMIT = 48 * 1024 * 1024;

/**
 * Prepares a draft at the given resolution and submits its first generation.
 */
const submitted = async (resolution = '4k') => {
  const fixture = studio();
  const { draft, ref } = await fixture.prepared();
  await fixture.tool('compose_update', { draft_id: draft.id, resolution });
  await fixture.tool('compose_generate', ref);

  return { draft, fixture, ref };
};

/**
 * Submits a generation at the given resolution and polls it to a stored result.
 */
const completed = async (resolution = '4k') => {
  const context = await submitted(resolution);
  MutableRef.set(context.fixture.state.ready, true);
  await context.fixture.tool('compose_poll', context.ref);

  return context;
};

/**
 * Starts a fresh version of a completed generation.
 */
const editOf = async (context: Awaited<ReturnType<typeof completed>>, instruction: string) => {
  return await context.fixture.tool('compose_edit', { draft_id: context.draft.id, instruction, source_request_id: context.ref.request_id });
};

/**
 * Downloads a result through a stub provider and returns the typed failure.
 */
const failedDownload = (fetch: Fetcher) => {
  return Effect.flip(new BflImageGenerator(fetch).download(RESULT_URL));
};

/**
 * Submits an unsupported resolution through the adapter and returns the typed failure.
 */
const unsupportedSubmission = (fetch: Fetcher) => {
  return Effect.flip(new BflImageGenerator(fetch).submit({ images: {}, prompt: CAPTION, resolution: '8k' }, 'test-key'));
};

/**
 * Result stream that reports cancellation and outgrows its false one-byte length header.
 */
const oversizedStream = (cancel: () => void) => {
  return () => {
    const chunk = new Uint8Array(16 * 1024 * 1024);

    const body = new ReadableStream({
      cancel,
      start: (controller) => {
        for (const part of [chunk, chunk, chunk, new Uint8Array([1])]) {
          controller.enqueue(part);
        }
      },
    });

    return new Response(body, { headers: { 'content-length': '1', 'content-type': 'image/png' } });
  };
};

/**
 * Declares an oversized result whose body must never be read.
 */
const oversizedDeclaration = () => {
  const response = new Response(new Uint8Array([1]), { headers: { 'content-length': `${RESULT_LIMIT + 1}`, 'content-type': 'image/png' } });
  const { body } = response;

  if (body === null) {
    throw new Error('A byte response always has a body');
  }

  vi.spyOn(body, 'getReader').mockImplementation(() => {
    throw new Error('Body must not be read');
  });

  return response;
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
    expect(fixture.submissions()[0].resolution).toBe(resolution);
  });

  it.each<WireValue>(['8k', '', null, 4096, { width: 4096 }])('rejects the unsupported resolution %j', async (resolution) => {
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
    await fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} The coat has a printed label reading 4K.` });
    await fixture.tool('compose_generate', ref);
    expect(fixture.submissions()[0].resolution).toBe('2k');
  });

  it('preserves the legacy 2k default when the draft has no resolution field', async () => {
    const fixture = studio();
    const { draft, ref } = await fixture.prepared();
    await reviseJson(fixture.bucket, draftKey(draft.id), (record) => {
      return Struct.omit(record, ['resolution']);
    });
    expect((await fixture.tool('compose_generate', ref)).resolution).toBe('2k');
  });

  it('retains the submitted class in the immutable generation snapshot', async () => {
    const { draft, fixture, ref } = await submitted();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    expect((await storedJson(fixture.bucket, jobKey(ref))).input.resolution).toBe('4k');
  });

  it('does not submit again when a repeated request has a changed draft resolution', async () => {
    const { draft, fixture, ref } = await submitted();
    await fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
    await fixture.tool('compose_generate', ref);
    expect(fixture.submissions()).toHaveLength(1);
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
    const context = await completed();
    await context.fixture.tool('compose_update', { draft_id: context.draft.id, resolution: '1k' });
    expect((await editOf(context, 'Change the hairstyle')).resolution).toBe('4k');
  });

  it('allows overriding resolution for a fresh version', async () => {
    const context = await completed();
    const child = await editOf(context, 'Render at 1k');
    await context.fixture.tool('compose_update', { draft_id: child.id, prompt: CAPTION, resolution: '1k' });
    await context.fixture.tool('compose_generate', { draft_id: child.id, request_id: 'resolution-version' });
    expect(Option.getOrThrow(Array.last(context.fixture.submissions())).resolution).toBe('1k');
  });

  it.effect('rejects an invalid adapter request with a custom validation error', () => {
    return Effect.gen(function* () {
      assertInstanceOf(yield* unsupportedSubmission(vi.fn<Fetcher>()), ValidationError);
    });
  });

  it.effect('rejects an invalid adapter resolution before a paid request', () => {
    const fetch = vi.fn<Fetcher>();

    return Effect.gen(function* () {
      yield* unsupportedSubmission(fetch);
      strictEqual(fetch.mock.calls.length, 0);
    });
  });

  it('exposes the supported resolution classes to MCP', () => {
    expect(toolContract('compose_update').inputSchema.properties.resolution.enum).toStrictEqual(CLASSES);
  });

  it('keeps resolution optional in the existing update contract', () => {
    expect(toolContract('compose_update').inputSchema.required).not.toContain('resolution');
  });
});

describe('Bounded high-resolution result downloads', () => {
  it.effect('reports a missing result body through the provider error class', () => {
    return Effect.gen(function* () {
      assertInstanceOf(yield* failedDownload(vi.fn<Fetcher>().mockResolvedValue(new Response(null, { headers: { 'content-type': 'image/png' } }))), BflError);
    });
  });

  it.effect('rejects an oversized declared result before reading its body', () => {
    return Effect.gen(function* () {
      assertMatch((yield* failedDownload(respondWith(oversizedDeclaration))).message, /Result too large/u);
    });
  });

  it.effect('cancels an oversized streamed result even with a false content length', () => {
    const cancel = vi.fn<() => void>();

    return Effect.gen(function* () {
      yield* failedDownload(respondWith(oversizedStream(cancel)));
      strictEqual(cancel.mock.calls.length, 1);
    });
  });

  it.effect('retains all bytes of a larger valid result', () => {
    const chunk = Bytes.concat([new Uint8Array(25 * 1024 * 1024 - 1), Uint8Array.of(99)]);

    return Effect.gen(function* () {
      const image = yield* new BflImageGenerator(vi.fn<Fetcher>().mockResolvedValue(imageResponse(chunk))).download(RESULT_URL);
      strictEqual(image.data.at(-1), 99);
    });
  });
});
