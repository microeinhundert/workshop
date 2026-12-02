import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { loader } from '#src/app/http/llms-full.ts';
import { RENDER_TIMEOUT, routeResponse } from '#tests/helpers/route-response.ts';

describe('The llms-full.txt route', () => {
  it.effect(
    'puts every page into one file as Markdown',
    () => {
      return Effect.gen(function* () {
        const full = yield* routeResponse(loader);

        assert.strictEqual(full.status, 200);
        assert.include(full.type, 'text/plain');
        assert.include(full.text, '# First steps');
        assert.include(full.text, '# Introduction');
      });
    },
    RENDER_TIMEOUT,
  );
});
