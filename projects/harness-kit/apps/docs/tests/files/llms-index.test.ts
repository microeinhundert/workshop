import { assert, describe, it } from '@effect/vitest';
import { loader } from '@microeinhundert/docs/app/http/llms-index.ts';
import { RENDER_TIMEOUT, routeResponse } from '@microeinhundert/docs/tests/helpers/route-response.ts';
import { Effect } from 'effect';
import { SITE_URL } from 'virtual:docs-site';

describe('The llms.txt route', () => {
  it.effect(
    'lists every page, each linking the absolute URL of its Markdown',
    () => {
      return Effect.gen(function* () {
        const index = yield* routeResponse(() => {
          return Promise.resolve(loader());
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
