import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { HttpClientRequest } from 'effect/http';

import { bodyText, createRequests, firstRequest, respondWith, scriptedFetch } from '#src/features/http/lib/fetch-stub.ts';
import { stubClient } from '#src/features/http/lib/http-client-stub.ts';
import { answerAlways, answerNext, forgetCalls, recordedCalls, scriptedOperation } from '#src/shared/lib/scripted-operation.ts';

/**
 * An operation that doubles its number unless a test scripts another answer.
 */
const doubling = () => {
  return scriptedOperation((value: number) => {
    return value * 2;
  });
};

describe('Scripted fetch', () => {
  describe('Scripted operations', () => {
    it('answers with the usual answer and records every call', () => {
      const operation = doubling();

      assert.deepStrictEqual([operation.run(1), operation.run(2)], [2, 4]);
      assert.deepStrictEqual(recordedCalls(operation), [[1], [2]]);
    });

    it('gives each scripted next answer once, in order, before the usual one', () => {
      const operation = doubling();
      answerNext(operation, () => {
        return -1;
      });
      answerNext(operation, (value) => {
        return value + 100;
      });

      assert.deepStrictEqual([operation.run(1), operation.run(1), operation.run(1)], [-1, 101, 2]);
    });

    it('replaces the usual answer and forgets the calls made so far', () => {
      const operation = doubling();
      operation.run(1);
      forgetCalls(operation);
      answerAlways(operation, (value) => {
        return value;
      });

      assert.deepStrictEqual([operation.run(7), operation.run(8)], [7, 8]);
      assert.deepStrictEqual(recordedCalls(operation), [[7], [8]]);
    });
  });

  describe('Fetch stubs', () => {
    it.effect('answers every request through its responder with the request URL', () => {
      return Effect.gen(function* () {
        const fetch = respondWith((url) => {
          return new Response(url);
        });

        const response = yield* Effect.promise(() => {
          return fetch.run('https://studio.test/images?page=2');
        });

        const text = yield* Effect.promise(() => {
          return response.text();
        });

        assert.strictEqual(text, 'https://studio.test/images?page=2');
      });
    });

    it.effect('finds the recorded requests whose URL holds a fragment, with their options', () => {
      return Effect.gen(function* () {
        const fetch = scriptedFetch(() => {
          return Promise.resolve(new Response());
        });

        yield* Effect.promise(() => {
          return Promise.all([
            fetch.run('https://studio.test/images', {
              method: 'POST',
            }),
            fetch.run('https://studio.test/groups'),
          ]);
        });

        const requests = createRequests(fetch);

        assert.deepStrictEqual(requests('/groups'), [
          {
            init: undefined,
            url: 'https://studio.test/groups',
          },
        ]);
        assert.strictEqual(firstRequest(fetch).init?.method, 'POST');
        assert.lengthOf(requests('studio.test'), 2);
      });
    });

    it('reads a byte body as text and leaves any other body as it is', () => {
      assert.strictEqual(bodyText(new TextEncoder().encode('{"a":1}')), '{"a":1}');
      assert.strictEqual(bodyText('plain'), 'plain');
      assert.isUndefined(bodyText(undefined));
    });

    it('fails to find a first request when none was made', () => {
      const fetch = scriptedFetch(() => {
        return Promise.resolve(new Response());
      });

      assert.throws(() => {
        firstRequest(fetch);
      });
    });
  });

  describe('HTTP client stubs', () => {
    it.effect('sends the client requests through the stubbed fetch', () => {
      return Effect.gen(function* () {
        const fetch = respondWith(() => {
          return new Response('stubbed', {
            status: 202,
          });
        });

        const client = yield* stubClient(fetch.run);

        const response = yield* client.execute(HttpClientRequest.get('https://studio.test/status'));
        const text = yield* response.text;

        assert.deepStrictEqual([response.status, text], [202, 'stubbed']);
        assert.deepStrictEqual(
          Array.map(createRequests(fetch)(''), ({ url }) => {
            return url;
          }),
          ['https://studio.test/status'],
        );
      });
    });
  });
});
