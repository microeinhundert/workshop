import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect, Option } from 'effect';

import { bodyText, createRequests, firstRequest, formParameters, neverAnswering, respondWith, scriptedFetch } from '#src/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '#src/shared/lib/scripted-operation.ts';

describe('Fetch stubs', () => {
  it.live('records a call it never answers', () => {
    return Effect.gen(function* () {
      const fetch = neverAnswering();

      const answer = yield* Effect.promise(() => {
        return fetch.run('https://studio.test/slow');
      }).pipe(Effect.timeoutOption(Duration.millis(20)));

      assert.deepStrictEqual([Option.isNone(answer), recordedCalls(fetch).length], [true, 1]);
    });
  });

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

  it('reads a form-encoded body into its parameters, a repeated name into an array', () => {
    assert.deepStrictEqual(formParameters('method=a.b&tag=x&tag=y&text=caf%C3%A9+au+lait'), {
      method: 'a.b',
      tag: ['x', 'y'],
      text: 'café au lait',
    });

    assert.deepStrictEqual(formParameters(new TextEncoder().encode('page=2')), {
      page: '2',
    });
    assert.deepStrictEqual(formParameters(undefined), {});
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
