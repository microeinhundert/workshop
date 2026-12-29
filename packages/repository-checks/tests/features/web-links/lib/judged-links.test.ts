import { assert, describe, it } from '@effect/vitest';
import { stubClient } from '@microeinhundert/test-kit';
import { Array, Duration, Effect, Fiber, pipe, Schema, String } from 'effect';
import { HttpClient } from 'effect/http';
import { TestClock } from 'effect/testing';

import { judgedLinks } from '#src/features/web-links/lib/judged-links.ts';

/**
 * A document that links to the given addresses.
 */
const documentOf = (urls: readonly string[]) => {
  return [
    {
      path: 'docs/guide.md',
      text: Array.join(
        Array.map(urls, (url) => {
          return `[x](${url})`;
        }),
        ' ',
      ),
    },
  ];
};

describe('judged links', () => {
  it.effect('gives each link what its address answered, and holds an address that cannot be reached for untold', () => {
    return Effect.gen(function* () {
      const client = yield* stubClient((input) => {
        const url = Schema.is(Schema.String)(input) ? input : new Request(input).url;

        if (pipe(url, String.includes('down.test'))) {
          return Promise.reject(new TypeError('fetch failed'));
        }

        return Promise.resolve(
          new Response('', {
            status: pipe(url, String.endsWith('/gone')) ? 404 : 200,
          }),
        );
      });

      const links = yield* judgedLinks(documentOf(['https://site.test/there', 'https://site.test/gone', 'https://down.test/'])).pipe(Effect.provideService(HttpClient.HttpClient, client));

      assert.deepStrictEqual(
        Array.map(links, ({ state, url }) => {
          return `${state} ${url}`;
        }),
        ['reached https://site.test/there', 'gone https://site.test/gone', 'untold https://down.test/'],
      );
    });
  });

  it.effect('gives up on a site that never answers', () => {
    return Effect.gen(function* () {
      const client = yield* stubClient(() => {
        return Promise.race<Response>([]);
      });

      const running = yield* judgedLinks(documentOf(['https://slow.test/'])).pipe(Effect.provideService(HttpClient.HttpClient, client), Effect.forkChild);

      yield* TestClock.adjust(Duration.minutes(1));

      const links = yield* Fiber.join(running);

      assert.deepStrictEqual(
        Array.map(links, ({ state }) => {
          return state;
        }),
        ['untold'],
      );
    });
  });
});
