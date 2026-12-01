import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { loader } from '#src/app/http/llms-index.ts';
import { RENDER_TIMEOUT, routeResponse } from '#tests/helpers/route-response.ts';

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
        assert.include(index.text, '(https://microeinhundert.github.io/flux-person-compose-studio/markdown/docs/getting-started/quick-start.md)');
        assert.include(index.text, '(https://microeinhundert.github.io/flux-person-compose-studio/markdown/docs/reference/cli.md)');
      });
    },
    RENDER_TIMEOUT,
  );
});
