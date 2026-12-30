import { Effect, Path } from 'effect';
import { Command } from 'effect/cli';

import { buildStorybook } from '#src/app/cli/build.ts';
import { storybookPlaces } from '#src/app/cli/storybook-places.ts';

/**
 * Builds the Storybook of the repository into this package's `dist/pages/`.
 */
const buildRepository = Effect.fn('buildRepository')(function* () {
  const path = yield* Path.Path;
  const { host, root } = yield* storybookPlaces;

  yield* buildStorybook({
    host,
    pages: path.join(host, 'dist', 'pages'),
    root,
  });
});

/**
 * `build`: the Storybook of the repository as static pages.
 */
export const buildCommand = Command.make('build', {}, buildRepository).pipe(Command.withDescription("Build the Storybook of every contributor's stories as static pages (dist/pages)"));
