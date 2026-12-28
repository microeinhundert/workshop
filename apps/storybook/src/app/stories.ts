import { Effect, Path } from 'effect';

import { indexedStoryIds } from '#src/shared/api/story-index.ts';

/**
 * The id of every story the one Storybook of the repository shows, read from the contributors' own files, for what
 * names a story from outside of it. It needs no built Storybook and takes some three seconds.
 */
export const storyIds = Effect.gen(function* () {
  const path = yield* Path.Path;

  return yield* indexedStoryIds(path.resolve(import.meta.dirname, '..', '..'));
});
