import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, strictEqual } from '@effect/vitest/utils';
import { Array, Bytes, Effect, MutableRef, Option, Schema } from 'effect';
import { expect, vi } from 'vite-plus/test';

import { jobRecord } from '#tests/helpers/addresses.ts';
import { imageResponse } from '#tests/helpers/bfl-api.ts';
import { storedJson } from '#tests/helpers/bucket.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';
import { respondWith } from '#tests/helpers/fetch-stub.ts';
import { type Fetcher, stubClient } from '#tests/helpers/http-client.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { RESOLUTIONS, ResolutionSchema } from '@/features/drafts/model/composition-settings';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { BflError } from '@/shared/model/errors';

/**
 * Whether a value is a resolution class the provider supports.
 */
const isResolution = Schema.is(ResolutionSchema);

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
const submitted = Effect.fn('submitted')(function* (resolution: string) {
  const fixture = yield* studio();
  const { draft, ref } = yield* fixture.prepared;
  yield* fixture.tool('compose_update', { draft_id: draft.id, resolution });
  yield* fixture.tool('compose_generate', ref);

  return { draft, fixture, ref };
});

/**
 * Submits a generation at the given resolution and polls it to a stored result.
 */
const completed = Effect.fn('completed')(function* (resolution: string) {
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

  it.effect('refuses an unsupported resolution as invalid tool parameters', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { draft } = yield* fixture.prepared;
      expect((yield* fixture.toolError('compose_update', { draft_id: draft.id, resolution: '8k' })).message).toMatch(/^Invalid parameters for tool 'compose_update'/u);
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
      const submission = yield* Effect.fromOption(Array.head(submissions));
      expect(submission.resolution).toBe('2k');
    });
  });

  it.effect('retains the submitted class in the immutable generation snapshot', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted('4k');
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
      expect((yield* storedJson(fixture.bucket, jobRecord(ref))).input?.resolution).toBe('4k');
    });
  });

  it.effect('does not submit again when a repeated request has a changed draft resolution', () => {
    return Effect.gen(function* () {
      const { draft, fixture, ref } = yield* submitted('4k');
      yield* fixture.tool('compose_update', { draft_id: draft.id, resolution: '1k' });
      yield* fixture.tool('compose_generate', ref);
      const submissions = yield* fixture.submissions;
      expect(submissions).toHaveLength(1);
    });
  });

  it.effect('reports the submitted resolution in completed result metadata', () => {
    return Effect.gen(function* () {
      const { fixture, ref } = yield* completed('4k');
      expect((yield* fixture.tool('compose_result', ref)).resolution).toBe('4k');
    });
  });

  it.effect('reports the submitted resolution in version history', () => {
    return Effect.gen(function* () {
      const { draft, fixture } = yield* completed('4k');
      const history = yield* fixture.tool('compose_history', { draft_id: draft.id });
      const entry = yield* Effect.fromOption(Array.head(history.generations));
      expect(entry.resolution).toBe('4k');
    });
  });

  it.effect('inherits the selected version’s resolution for a fresh follow-up', () => {
    return Effect.gen(function* () {
      const context = yield* completed('4k');
      yield* context.fixture.tool('compose_update', { draft_id: context.draft.id, resolution: '1k' });
      expect((yield* editOf(context, 'Change the hairstyle')).resolution).toBe('4k');
    });
  });

  it.effect('allows overriding resolution for a fresh version', () => {
    return Effect.gen(function* () {
      const context = yield* completed('4k');
      const child = yield* editOf(context, 'Render at 1k');
      yield* context.fixture.tool('compose_update', { draft_id: child.id, prompt: CAPTION, resolution: '1k' });
      yield* context.fixture.tool('compose_generate', { draft_id: child.id, request_id: 'resolution-version' });
      const submissions = yield* context.fixture.submissions;
      expect(Option.getOrThrow(Array.last(submissions)).resolution).toBe('1k');
    });
  });
});

describe('Resolution classes', () => {
  it.each(['8k', '', '4K', '2048x2048'])('rejects the unsupported class %j', (resolution) => {
    expect(isResolution(resolution)).toBe(false);
  });

  it.prop('accepts no value outside the provider classes', { value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean, Schema.Null]) }, ({ value }) => {
    return isResolution(value) === Array.contains(RESOLUTIONS, value);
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
