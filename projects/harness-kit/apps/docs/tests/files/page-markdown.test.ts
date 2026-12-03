import { assert, describe, it } from '@effect/vitest';
import { loader } from '@microeinhundert/docs/app/http/page-markdown.ts';
import { RENDER_TIMEOUT, routeResponse } from '@microeinhundert/docs/tests/helpers/route-response.ts';
import { Array, Effect } from 'effect';

/**
 * What the route answers for a path below the Markdown route.
 */
const markdownAt = (splat: string | undefined) => {
  return routeResponse(() => {
    return loader({
      params: {
        '*': splat,
      },
    });
  });
};

describe('The page Markdown route', () => {
  it.effect(
    'serves a page as Markdown with its title, description and embedded examples',
    () => {
      return Effect.gen(function* () {
        const page = yield* markdownAt('docs/getting-started/quick-start.md');

        assert.strictEqual(page.status, 200);
        assert.include(page.type, 'text/markdown');
        assert.match(page.text, /^# .+\n\n> .+/u);
        assert.include(page.text, 'GIT_CONVENTIONS');
        assert.notInclude(page.text, '<include');
      });
    },
    RENDER_TIMEOUT,
  );

  it.effect('answers a path that names no page, or lies outside the docs, with 404', () => {
    return Effect.gen(function* () {
      const pages = yield* Effect.forEach(['docs/no/such/page.md', 'elsewhere/page.md', undefined], markdownAt, {
        concurrency: 1,
      });

      assert.deepStrictEqual(
        Array.map(pages, (page) => {
          return page.status;
        }),
        [404, 404, 404],
      );
    });
  });
});
