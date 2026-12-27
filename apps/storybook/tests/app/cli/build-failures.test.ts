import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, temporaryDirectory, writeFiles } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Path, Ref } from 'effect';
import { CliError } from 'effect/cli';
import { ChildProcessSpawner } from 'effect/process';

import { StorybookNotBuilt } from '#src/app/cli/build-failures.ts';
import { buildStorybook } from '#src/app/cli/build.ts';

/**
 * Builds the Storybook of a repository without contributors with a Storybook that answers as given; the failure,
 * the variables Storybook was given, and whether the build left a record of its sources.
 */
const failedBuild = Effect.fn('failedBuild')(function* (answer: ProcessAnswer) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* temporaryDirectory();
  const host = path.join(root, 'apps', 'host');

  yield* writeFiles(root, {
    // What an earlier build left behind.
    'apps/host/dist/sources.json': '{ "folders": [], "hashes": "" }',
    'apps/host/package.json': '{ "name": "host" }',
    'apps/host/src/app.ts': '',
    'package.json': '{ "workspaces": ["apps/*"] }',
  });

  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const spawner = scriptedSpawner(started, Function.constant(answer));

  const failure = yield* buildStorybook({
    host,
    pages: path.join(host, 'dist', 'pages'),
    root,
  }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner), Effect.flip);

  const recorded = yield* fileSystem.exists(path.join(host, 'dist', 'sources.json'));

  const processes = yield* Ref.get(started);

  return {
    failure,
    recorded,
    variables: Array.map(processes, ({ env }) => {
      return env.variables;
    }),
  };
}, Effect.scoped);

layer(NodeServices.layer)('A build Storybook does not finish', (it) => {
  it.effect.each([
    {
      answer: failing(''),
      message: 'storybook build ended with exit code 1; its error is above.',
      title: 'fails with its exit code and leaves no record, nor that of an earlier build',
    },
    {
      answer: signalled('SIGKILL'),
      message: 'storybook build was ended by SIGKILL.',
      title: 'fails with the signal that ended it and leaves no record',
    },
  ])('$title', ({ answer, message }) => {
    return Effect.gen(function* () {
      const { failure, recorded, variables } = yield* failedBuild(answer);

      assert.instanceOf(failure, StorybookNotBuilt);
      assert.strictEqual(failure[CliError.userMessage], message);
      assert.isFalse(recorded);
      assert.deepStrictEqual(variables, [
        {
          NODE_ENV: 'production',
          STORYBOOK_DISABLE_TELEMETRY: '1',
        },
      ]);
    });
  });
});
