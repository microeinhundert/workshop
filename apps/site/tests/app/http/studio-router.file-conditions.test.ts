import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { generationPath } from '#tests/helpers/addresses.ts';
import { responseBytes, responseText } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

/**
 * How a download is requested: with which headers and method.
 */
interface Download {
  readonly headers?: {
    readonly [key: string]: string;
  };
  readonly method?: string;
}

/**
 * Completes a generation and requests its original download with the given method and headers, after a first request
 * that learned the file's ETag and size.
 */
const download = Effect.fn('download')(function* ({ headers = {}, method = 'GET' }: Download = {}) {
  const fixture = yield* studio();
  const { ref } = yield* fixture.completed;
  const path = generationPath('download', ref);

  const first = yield* fixture.get(path);
  const etag = yield* Effect.fromNullishOr(first.headers.get('etag'));
  const bytes = yield* responseBytes(first);

  const response = yield* fixture.request(path, {
    headers,
    method,
  });

  return {
    etag,
    response,
    size: bytes.byteLength,
  };
});

describe('Conditional and ranged file requests', () => {
  it.effect('serves the whole original with its validators, disposition and cache policy', () => {
    return Effect.gen(function* () {
      const { etag, response, size } = yield* download();

      assert.deepStrictEqual(
        [response.status, response.headers.get('content-length'), response.headers.get('accept-ranges'), response.headers.get('cache-control'), response.headers.get('x-content-type-options'), response.headers.get('etag')],
        [200, `${size}`, 'bytes', 'private, no-store', 'nosniff', etag],
      );
      assert.match(etag, /^"[^"]+"$/u);
      assert.match(response.headers.get('content-disposition') ?? '', /^attachment; filename=flux-composition\./u);
      assert.isNull(response.headers.get('last-modified'));
    });
  });

  it.effect('answers HEAD with the headers of the file and no body', () => {
    return Effect.gen(function* () {
      const { response, size } = yield* download({
        method: 'HEAD',
      });

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual([response.status, response.headers.get('content-length'), bytes.byteLength], [200, `${size}`, 0]);
      assert.match(response.headers.get('content-type') ?? '', /^image\//u);
    });
  });

  it.effect('answers a current If-None-Match with a 304 that carries the validators and no body', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const path = generationPath('download', ref);
      const first = yield* fixture.get(path);
      const etag = first.headers.get('etag') ?? '';

      const response = yield* fixture.get(path, {
        headers: {
          'if-none-match': etag,
        },
      });

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual([response.status, response.headers.get('etag'), response.headers.get('accept-ranges'), bytes.byteLength], [304, etag, 'bytes', 0]);
      assert.match(response.headers.get('content-disposition') ?? '', /^attachment;/u);
    });
  });

  it.effect('refuses an If-Match that does not name the file with a 412', () => {
    return Effect.gen(function* () {
      const { etag, response } = yield* download({
        headers: {
          'if-match': '"other"',
        },
      });

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.status, text, response.headers.get('etag')], [412, 'Precondition Failed', etag]);
      assert.strictEqual(response.headers.get('content-type'), 'text/plain;charset=UTF-8');
    });
  });

  it.effect('serves one range as a 206 with its position and length', () => {
    return Effect.gen(function* () {
      const { etag, response, size } = yield* download({
        headers: {
          range: 'bytes=-5',
        },
      });

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual([response.status, bytes.byteLength, response.headers.get('content-length'), response.headers.get('content-range'), response.headers.get('etag')], [206, 5, '5', `bytes ${size - 5}-${size - 1}/${size}`, etag]);
    });
  });

  it.effect('serves the whole file when the If-Range of a range request no longer holds', () => {
    return Effect.gen(function* () {
      const { response, size } = yield* download({
        headers: {
          'if-range': '"stale"',
          range: 'bytes=0-3',
        },
      });

      const bytes = yield* responseBytes(response);
      assert.deepStrictEqual([response.status, bytes.byteLength], [200, size]);
    });
  });

  it.effect('serves the range when the If-Range of a range request names the file', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const path = generationPath('download', ref);
      const first = yield* fixture.get(path);

      const response = yield* fixture.get(path, {
        headers: {
          'if-range': first.headers.get('etag') ?? '',
          range: 'bytes=0-3',
        },
      });

      assert.strictEqual(response.status, 206);
    });
  });

  it.effect.each([
    {
      expected: 416,
      range: 'bytes=999999999-',
    },
    {
      expected: 416,
      range: 'bytes=0-1,5-6',
    },
    {
      expected: 400,
      range: 'bytes=abc',
    },
    {
      expected: 200,
      range: 'items=0-1',
    },
  ])('answers Range: $range with $expected', ({ expected, range }) => {
    return Effect.gen(function* () {
      const { response } = yield* download({
        headers: {
          range,
        },
      });

      assert.strictEqual(response.status, expected);
    });
  });

  it.effect('names the size of the file when it refuses a range', () => {
    return Effect.gen(function* () {
      const { response, size } = yield* download({
        headers: {
          range: 'bytes=999999999-',
        },
      });

      const text = yield* responseText(response);
      assert.deepStrictEqual([response.headers.get('content-range'), text], [`bytes */${size}`, 'Range Not Satisfiable']);
    });
  });
});
