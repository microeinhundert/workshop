import { assert, describe, it } from '@effect/vitest';
import { llmsIndexLoader, RENDER_TIMEOUT, routeResponse } from '@microeinhundert/docs/testing';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

describe('The llms.txt route', () => {
  it.effect(
    'lists every page, each linking the absolute URL of its Markdown',
    () => {
      return Effect.gen(function* () {
        const index = yield* routeResponse(() => {
          return Promise.resolve(llmsIndexLoader());
        });

        assert.strictEqual(index.status, 200);
        assert.include(index.type, 'text/plain');
        assert.include(index.text, '# harness-kit');
        assert.include(index.text, `(${SITE_URL}markdown/docs/getting-started/quick-start.md)`);
        assert.include(index.text, `(${SITE_URL}markdown/docs/reference/cli.md)`);
      });
    },
    RENDER_TIMEOUT,
  );
});
