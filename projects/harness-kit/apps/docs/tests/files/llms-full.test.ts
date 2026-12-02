import { assert, describe, it } from '@effect/vitest';
import { loader } from '@microeinhundert/docs/app/http/llms-full.ts';
import { RENDER_TIMEOUT, routeResponse } from '@microeinhundert/docs/tests/helpers/route-response.ts';
import { Effect } from 'effect';

describe('The llms-full.txt route', () => {
  it.effect(
    'puts every page into one file as Markdown',
    () => {
      return Effect.gen(function* () {
        const full = yield* routeResponse(loader);

        assert.strictEqual(full.status, 200);
        assert.include(full.type, 'text/plain');
        assert.include(full.text, '# Quick start');
        assert.include(full.text, '# Command line');
      });
    },
    RENDER_TIMEOUT,
  );
});
