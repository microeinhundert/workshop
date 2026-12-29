#!/usr/bin/env node
import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Effect, Path } from 'effect';
import { Command, Flag } from 'effect/cli';

import { buildStorybook } from '#src/app/cli/build.ts';
import { reviewChange } from '#src/app/cli/review.ts';

/**
 * Version the command line reports; the package is private and unversioned.
 */
const VERSION = '0.0.0';

/**
 * Where the repository is, and the folder of this package, whose
 * own `.storybook/` shows the stories of every contributor of it.
 */
const places = Effect.gen(function* () {
  const path = yield* Path.Path;
  const root = yield* workspaceRoot(import.meta.dirname);

  return {
    host: path.resolve(import.meta.dirname, '..', '..'),
    root,
  };
});

/**
 * Builds the Storybook of the repository into this package's `dist/pages/`.
 */
const buildRepository = Effect.fn('buildRepository')(function* () {
  const path = yield* Path.Path;
  const { host, root } = yield* places;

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
 * The revision a branch is compared with.
 */
const sinceFlag = Flag.String('since').pipe(Flag.withDescription('The branch, tag or commit whose changes since are shown'), Flag.withDefault('origin/main'));

/**
 * `review`: what a branch changes in how the parts and screens look, on Storybook's page for reviews.
 */
const reviewCommand = Command.make(
  'review',
  {
    since: sinceFlag,
  },
  Effect.fn('reviewRepository')(function* ({ since }) {
    const { host, root } = yield* places;

    yield* reviewChange({
      host,
      root,
      since,
    });
  }),
).pipe(Command.withDescription('Show the stories of what this branch changes, on a page of this machine, until it is ended'));

/**
 * Both commands, on Node's file system and processes.
 */
Command.make('house-storybook').pipe(
  Command.withDescription('The one Storybook of the repository'),
  Command.withSubcommands([buildCommand, reviewCommand]),
  Command.run({
    version: VERSION,
  }),
  Effect.provide(NodeServices.layer),
  NodeRuntime.runMain(),
);
