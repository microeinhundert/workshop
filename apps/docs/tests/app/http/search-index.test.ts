import { assert, describe, it } from '@effect/vitest';
import { Cause, Effect } from 'effect';

import { loader } from '#src/app/http/search-index.ts';

describe('The search index route', () => {
  it.effect('exports an index of every docs page and its headings', () => {
    return Effect.gen(function* () {
      const response = yield* Effect.tryPromise({
        catch: Cause.die,
        try: loader,
      });

      const index = yield* Effect.tryPromise({
        catch: Cause.die,
        try: () => {
          return response.text();
        },
      });

      assert.strictEqual(response.status, 200);
      assert.include(index, '"/docs#the-dispatcher-merges-the-decisions"');
    });
  });
});
