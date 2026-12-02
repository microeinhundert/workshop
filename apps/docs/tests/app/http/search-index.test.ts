import { assert, describe, it } from '@effect/vitest';
import { Duration, Effect } from 'effect';

import { loader } from '#src/app/http/search-index.ts';

/**
 * How long building the index may take: it compiles every page, which takes a few seconds under coverage on a loaded
 * machine, about Vitest's default limit.
 */
const INDEX_TIMEOUT = Duration.toMillis(Duration.seconds(30));

describe('The search index route', () => {
  it.effect(
    'exports an index of every docs page and its headings',
    () => {
      return Effect.gen(function* () {
        const response = yield* Effect.promise(loader);

        const index = yield* Effect.promise(() => {
          return response.text();
        });

        assert.strictEqual(response.status, 200);
        assert.include(index, '"/docs/guides/first-steps#read-the-answer"');
        assert.include(index, '"/docs/guides/first-steps"');
      });
    },
    INDEX_TIMEOUT,
  );
});
