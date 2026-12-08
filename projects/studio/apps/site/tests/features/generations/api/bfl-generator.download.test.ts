import { assert, describe, it } from '@effect/vitest';
import { type FetchStub, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { Array, Bytes, ByteSize, Cause, Duration, Effect, MutableRef } from 'effect';

import { BflImageGenerator } from '#src/features/generations/api/bfl-generator.ts';
import { RESULT_EXPIRY_AGE } from '#src/features/generations/model/result-delivery.ts';
import { BflError, BflRequestFailed, BflResultExpired } from '#src/shared/model/bfl-failures.ts';
import { imageResponse } from '#tests/helpers/bfl-api.ts';

/**
 * Delivery URL the download tests fetch.
 */
const RESULT_URL = 'https://delivery.bfl.ai/result.png';

/**
 * Largest result the adapter accepts, in bytes.
 */
const RESULT_LIMIT = ByteSize.toNumberUnsafe(ByteSize.mebibytes(48));

/**
 * Fetch stub for downloads that fail before any request is sent.
 */
const UNUSED_FETCH = respondWith(() => {
  return imageResponse(new Uint8Array([1]));
});

/**
 * The age of a generation whose result delivery has not yet expired.
 */
const FRESH = Duration.minutes(1);

/**
 * Downloads the result of a generation of the given age through a stub provider.
 */
const download = Effect.fnUntraced(function* (fetch: FetchStub, url: string = RESULT_URL, age: Duration.Duration = FRESH) {
  const client = yield* stubClient(fetch.run);

  return yield* new BflImageGenerator(client).download(url, age);
});

/**
 * Downloads a result through a stub provider and returns the typed failure.
 */
const failedDownload = (fetch: FetchStub, url = RESULT_URL, age: Duration.Duration = FRESH) => {
  return Effect.flip(download(fetch, url, age));
};

/**
 * Result stream that counts its cancellations and outgrows its false one-byte length header.
 */
const oversizedStream = (cancels: MutableRef.MutableRef<number>) => {
  return () => {
    const chunk = new Uint8Array(ByteSize.toNumberUnsafe(ByteSize.mebibytes(16)));

    const body = new ReadableStream({
      cancel: () => {
        MutableRef.increment(cancels);
      },
      start: (controller) => {
        Array.forEach([chunk, chunk, chunk, new Uint8Array([1])], (part) => {
          controller.enqueue(part);
        });
      },
    });

    return new Response(body, {
      headers: {
        'content-length': '1',
        'content-type': 'image/png',
      },
    });
  };
};

/**
 * Declares an oversized result whose body must never be read: the body only pulls when a reader asks for data, and
 * a pull fails the read.
 */
const oversizedDeclaration = () => {
  const body = new ReadableStream<Uint8Array>(
    {
      pull: () => {
        throw new Error('Body must not be read');
      },
    },
    {
      highWaterMark: 0,
    },
  );

  return new Response(body, {
    headers: {
      'content-length': `${RESULT_LIMIT + 1}`,
      'content-type': 'image/png',
    },
  });
};

describe('BFL result downloads', () => {
  it.effect('reports a missing result body through the provider error class', () => {
    const fetch = respondWith(() => {
      return new Response(null, {
        headers: {
          'content-type': 'image/png',
        },
      });
    });

    return Effect.gen(function* () {
      const failure = yield* failedDownload(fetch);

      assert.instanceOf(failure, BflError);
    });
  });

  it.effect('rejects an oversized declared result before reading its body', () => {
    return Effect.gen(function* () {
      const failure = yield* failedDownload(respondWith(oversizedDeclaration));

      assert.match(failure.message, /Result too large/u);
    });
  });

  it.effect('cancels an oversized streamed result even with a false content length', () => {
    const cancels = MutableRef.make(0);
    const fetch = cancels.pipe(oversizedStream, respondWith);

    return Effect.gen(function* () {
      yield* failedDownload(fetch);

      assert.strictEqual(MutableRef.get(cancels), 1);
    });
  });

  it.effect('retains all bytes of a larger valid result', () => {
    const chunk = Bytes.concat([new Uint8Array(ByteSize.toNumberUnsafe(ByteSize.mebibytes(25)) - 1), Uint8Array.of(99)]);

    const fetch = respondWith(() => {
      return imageResponse(chunk);
    });

    return Effect.gen(function* () {
      const image = yield* download(fetch);

      assert.strictEqual(image.data.at(-1), 99);
    });
  });

  it.effect('identifies a malformed BFL result URL as a provider failure', () => {
    return Effect.gen(function* () {
      const failure = yield* failedDownload(UNUSED_FETCH, 'invalid');

      assert.instanceOf(failure, BflError);
    });
  });

  it.effect('retains a provider URL parsing cause for server-side diagnosis', () => {
    return Effect.gen(function* () {
      const failure = yield* failedDownload(UNUSED_FETCH, 'invalid');

      assert.instanceOf(failure.cause, Cause.IllegalArgumentError);
    });
  });

  it.effect.each([{ status: 403 }, { status: 404 }, { status: 410 }])('reports a delivery URL the host refuses with $status after the delivery window as an expired result', ({ status }) => {
    const fetch = respondWith(() => {
      return new Response(null, {
        status,
      });
    });

    return Effect.gen(function* () {
      const failure = yield* failedDownload(fetch, RESULT_URL, Duration.sum(RESULT_EXPIRY_AGE, Duration.seconds(1)));

      assert.instanceOf(failure.reason, BflResultExpired);
    });
  });

  it.effect.each([{ status: 403 }, { status: 404 }, { status: 410 }])('keeps a delivery URL the host refuses with $status inside the delivery window resumable', ({ status }) => {
    const fetch = respondWith(() => {
      return new Response(null, {
        status,
      });
    });

    return Effect.gen(function* () {
      const failure = yield* failedDownload(fetch, RESULT_URL, RESULT_EXPIRY_AGE);

      assert.instanceOf(failure.reason, BflRequestFailed);
    });
  });

  it.effect('keeps a delivery refusal that is no expiry resumable after the delivery window', () => {
    const fetch = respondWith(() => {
      return new Response(null, {
        status: 400,
      });
    });

    return Effect.gen(function* () {
      const failure = yield* failedDownload(fetch, RESULT_URL, Duration.sum(RESULT_EXPIRY_AGE, Duration.hours(1)));

      assert.instanceOf(failure.reason, BflRequestFailed);
    });
  });
});
