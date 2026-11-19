import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, strictEqual } from '@effect/vitest/utils';
import { Array, Bytes, Effect, MutableRef, Option } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { BflError } from '@/shared/model/errors';

import { jobKey } from './helpers/addresses.ts';
import { storedJson } from './helpers/bucket.ts';
import { type Fetcher, stubClient } from './helpers/http-client.ts';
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
const submitted = Effect.fn('submitted')(function* (resolution = '4k') {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.prepared;
  yield* fixture.tool('compose_update', { draft_id: draft.id, resolution });
  yield* fixture.tool('compose_generate', ref);

  return { draft, fixture, ref };
});

/**
 * Submits a generation at the given resolution and polls it to a stored result.
 */
const completed = Effect.fn('completed')(function* (resolution = '4k') {
  const context = yield* submitted(resolution);
  MutableRef.set(context.fixture.state.ready, true);
  yield* context.fixture.tool('compose_poll', context.ref);

  return context;
});

/**
 * Starts a fresh version of a completed generation.
 */
const editOf = (context: Effect.Success<ReturnType<typeof completed>>, instruction: string) => {
  return context.fixture.tool('compose_edit', { draft_id: context.draft.id, instruction, source_request_id: context.ref.request_id });
};

/**
 * Downloads a result through a stub provider and returns the typed failure.
 */
const failedDownload = (fetch: Fetcher) => {
  return Effect.flip(new BflImageGenerator(stubClient(fetch)).download(RESULT_URL));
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
  it.effect('defaults a new draft to 2k', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      expect((yield* fixture.tool('compose_create')).resolution).toBe('2k');
    });
  });

  it.effect('persists a requested resolution on the draft', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('4k');
    });
  });

  it.effect.each(CLASSES)('sends the requested %s class to BFL', (resolution) => {
    return Effect.gen(function* () {
      const { fixture } = yield* submitted(resolution);
      const submissions = yield* fixture.submissions;
      expect(submissions[0].resolution).toBe(resolution);
    });
  });

  it.effect.each<readonly [WireValue]>([['8k'], [''], [null], [4096], [{ width: 4096 }]])('rejects the unsupported resolution %j', ([resolution]) => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      expect((yield* fixture.toolError('compose_update', { draft_id: draft.id, resolution })).message).toMatch(/^Invalid parameters for tool 'compose_update'/u);
    });
  });

  it.effect('keeps the prior resolution after an invalid update', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      yield* fixture.call('compose_update', { draft_id: draft.id, resolution: '8k' });
      expect((yield* fixture.tool('compose_read', { draft_id: draft.id })).resolution).toBe('2k');
    });
  });

  it.effect('does not contact BFL while updating resolution', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      fixture.fetch.mockClear();
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '4k' });
      expect(fixture.fetch).not.toHaveBeenCalled();
    });
  });

  it.effect('does not treat resolution-like image content as an output setting', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft, ref } = yield* fixture.prepared;
      yield* fixture.tool('compose_update', { draft_id: draft.id, prompt: `${CAPTION} The coat has a printed label reading 4K.` });
      yield* fixture.tool('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions[0].resolution).toBe('2k');
    });
  });

  it.effect('retains the submitted class in the immutable generation snapshot', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted();
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
      expect((yield* storedJson(fixture.bucket, jobKey(ref))).input.resolution).toBe('4k');
    });
  });

  it.effect('does not submit again when a repeated request has a changed draft resolution', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted();
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
      yield* fixture.tool('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('reports the submitted resolution in completed result metadata', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed();
      expect((yield* fixture.tool('compose_result', ref)).resolution).toBe('4k');
    });
  });

  it.effect('reports the submitted resolution in version history', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* completed();
      expect((yield* fixture.tool('compose_history', { draft_id: draft.id })).generations[0].resolution).toBe('4k');
    });
  });

  it.effect('inherits the selected version’s resolution for a fresh follow-up', () => {
    return Effect.gen(function* () {
      const context = yield* completed();
      yield* context.fixture.tool('compose_update', { draft_id: context.draft.id, resolution: '1k' });
      expect((yield* editOf(context, 'Change the hairstyle')).resolution).toBe('4k');
    });
  });

  it.effect('allows overriding resolution for a fresh version', () => {
    return Effect.gen(function* () {
      const context = yield* completed();
      const child = yield* editOf(context, 'Render at 1k');
      yield* context.fixture.tool('compose_update', { draft_id: child.id, prompt: CAPTION, resolution: '1k' });
      yield* context.fixture.tool('compose_generate', { draft_id: child.id, request_id: 'resolution-version' });
      const submissions = yield* context.fixture.submissions;
      expect(Option.getOrThrow(Array.last(submissions)).resolution).toBe('1k');
    });
  });

  it.effect('exposes the supported resolution classes to MCP', () => {
    return Effect.gen(function* () {
      expect((yield* toolContract('compose_update')).inputSchema.properties.resolution.enum).toStrictEqual(CLASSES);
    });
  });

  it.effect('keeps resolution optional in the existing update contract', () => {
    return Effect.gen(function* () {
      expect((yield* toolContract('compose_update')).inputSchema.required).not.toContain('resolution');
    });
  });
});

describe('Bounded high-resolution result downloads', () => {
  it.effect('reports a missing result body through the provider error class', () => {
    return Effect.gen(function* () {
      const failure = yield* failedDownload(vi.fn<Fetcher>().mockResolvedValue(new Response(null, { headers: { 'content-type': 'image/png' } })));
      assertInstanceOf(failure, BflError);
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
      const image = yield* new BflImageGenerator(stubClient(vi.fn<Fetcher>().mockResolvedValue(imageResponse(chunk)))).download(RESULT_URL);
      strictEqual(image.data.at(-1), 99);
    });
  });
});
