import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, Path } from 'effect';
import { Command } from 'effect/cli';

import { buildStorybook } from '#src/app/cli/build.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * Builds the Storybook of this package's own `.storybook/`, which shows the stories of every contributor of the
 * repository, into its `dist/pages/`.
 */
const buildRepository = Effect.fn('buildRepository')(function* () {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);
  const host = path.resolve(import.meta.dirname, '..', '..');

  yield* buildStorybook({
    host,
    pages: path.join(host, 'dist', 'pages'),
    root,
  });
});

/**
 * `build`: the Storybook of the repository as static pages.
 */
const buildCommand = Command.make('build', {}, buildRepository).pipe(Command.withDescription("Build the Storybook of every contributor's stories as static pages (dist/pages)"));

/**
 * Builds the Storybook, on Node's file system and processes.
 */
Command.run(buildCommand, {
  version: VERSION,
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
