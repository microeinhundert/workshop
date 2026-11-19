import { describe, it } from '@effect/vitest';
import { assertInstanceOf, assertMatch, strictEqual } from '@effect/vitest/utils';
import { Bytes, Cause, Effect } from 'effect';
import { vi } from 'vite-plus/test';

import { imageResponse } from '#tests/helpers/bfl-api.ts';
import { respondWith } from '#tests/helpers/fetch-stub.ts';
import { type Fetcher, stubClient } from '#tests/helpers/http-client.ts';
import { BflImageGenerator } from '@/features/generations/api/bfl-generator';
import { BflError } from '@/shared/model/bfl-errors';

/**
 * Delivery URL the download tests fetch.
 */
const RESULT_URL = 'https://delivery.bfl.ai/result.png';

/**
 * Largest result the adapter accepts, in bytes.
 */
const RESULT_LIMIT = 48 * 1024 * 1024;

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

describe('Result download failures', () => {
  it.effect('identifies a malformed BFL result URL as a provider failure', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new BflImageGenerator(stubClient(vi.fn<typeof fetch>())).download('invalid'));
      assertInstanceOf(failure, BflError);
    });
  });

  it.effect('retains a provider URL parsing cause for server-side diagnosis', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(new BflImageGenerator(stubClient(vi.fn<typeof fetch>())).download('invalid'));
      assertInstanceOf(failure.cause, Cause.IllegalArgumentError);
    });
  });
});
