import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Duration, Effect, Path, pipe, String } from 'effect';

import { indexedStoryIds } from '#src/shared/api/story-index.ts';

/**
 * How long a case may take: Storybook starts, and reads the stories. Longer than the list's own deadline, whose
 * failure says more.
 */
const INDEX_TIMEOUT = Duration.toMillis(Duration.minutes(3));

/**
 * The folder of a Storybook of the fixtures.
 */
const fixture = Effect.fn('fixture')(function* (name: string) {
  const path = yield* Path.Path;

  return path.resolve(import.meta.dirname, '..', '..', 'fixtures', name);
});

// The live clock, so that the deadline of Storybook's list runs out.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('indexedStoryIds', (it) => {
  it.effect(
    'lists the stories of every contributor by their ids, without their tests and the docs pages',
    () => {
      return Effect.gen(function* () {
        const host = yield* fixture('host');
        const ids = yield* indexedStoryIds(host);

        assert.deepStrictEqual(pipe(ids, Array.sort(String.Order)), ['fixture-clipped-foundations-colour--colour', 'fixture-clipped-note--main', 'plain-note--main', 'plain-note--windowed']);
      });
    },
    INDEX_TIMEOUT,
  );

  it.effect(
    'fails with what Storybook says where there is no Storybook',
    () => {
      return Effect.gen(function* () {
        const folder = yield* fixture('repository');

        const told = yield* indexedStoryIds(folder).pipe(
          Effect.as('a list of stories'),
          Effect.catchTag('ToolFailed', ({ message, output }) => {
            return Effect.succeed(`${message}\n${output}`);
          }),
        );

        assert.include(told, 'storybook index ended with exit code 1');
        assert.include(told, '.storybook');
      });
    },
    INDEX_TIMEOUT,
  );
});
