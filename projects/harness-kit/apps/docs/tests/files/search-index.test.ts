import { assert, describe, it } from '@effect/vitest';
import { loader } from '@microeinhundert/docs/app/http/search-index.ts';
import { Duration, Effect } from 'effect';

/**
 * How long building the index may take: it compiles every page, the generated reference pages with their JSON Schemas
 * among them, which takes about 5 seconds under coverage on a loaded machine, Vitest's default limit.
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
        assert.include(index, '"/docs/getting-started/how-a-hook-call-is-decided#a-hook-fails-closed"');
        assert.include(index, '"/docs/reference/cli#harness-kit-settings-sync"');
      });
    },
    INDEX_TIMEOUT,
  );
});
