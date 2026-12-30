import { NodeRuntime, NodeServices } from '@effect/platform-node';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Console, Effect, Function, Path } from 'effect';
import { Argument, Command } from 'effect/cli';

import { BuildScripts } from '#src/shared/api/build-scripts.ts';
import { Site } from '#src/shared/api/site.ts';

/**
 * How a build ended, in words: its failure's message, or that it built.
 */
const outcome = Effect.match({
  onFailure: ({ message }: Error) => {
    return message;
  },
  onSuccess: Function.constant('built'),
});

/**
 * The `compile` script of the manifest in a folder.
 */
const script = Effect.fnUntraced(function* (folder: string) {
  const buildScripts = yield* BuildScripts.make;

  return yield* outcome(buildScripts.run(folder, 'compile'));
});

/**
 * The site of `@acme/site` in a repository.
 */
const site = Effect.fnUntraced(function* (root: string) {
  const path = yield* Path.Path;
  const pages = yield* Site.make;

  return yield* outcome(
    pages.build({
      basePath: '',
      builder: {
        kind: 'task',
        name: 'build',
      },
      folder: root,
      output: path.join(root, 'dist'),
      root,
      workspace: '@acme/site',
    }),
  );
});

/**
 * The builds by the name the program takes each by.
 */
const BUILDS = LookupTable.make({
  script,
  site,
});

/**
 * Builds in a folder as a job does, in a process of its own (`build-command.test.ts`), so that a test reads what
 * reaches each of its outputs: how the build ended goes to standard output.
 */
const program = Command.make(
  'build-program',
  {
    build: Argument.Literals('build', ['script', 'site']),
    folder: Argument.String('folder'),
  },
  Effect.fnUntraced(function* ({ build, folder }) {
    const words = yield* BUILDS.get(build)(folder);

    yield* Console.log(words);
  }),
);

Command.run(program, {
  version: '1.0.0',
}).pipe(Effect.provide(NodeServices.layer), NodeRuntime.runMain());
