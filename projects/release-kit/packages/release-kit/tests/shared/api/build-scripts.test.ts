import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { failing, HANGING, printing, type ProcessAnswer, scriptedSpawner, signalled, type StartedProcess, temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, ConfigProvider, Effect, Exit, FileSystem, Function, Option, Path, Ref } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { BuildScripts } from '#src/shared/api/build-scripts.ts';
import { withRetriesElapsed } from '#tests/helpers/elapsed-retries.ts';

/**
 * Runs the `compile` script of a workspace's folder.
 */
const compileIn = Effect.fnUntraced(function* (folder: string) {
  const buildScripts = yield* BuildScripts;

  yield* buildScripts.run(folder, 'compile');
});

/**
 * Runs the `compile` script over a spawner that answers as given: the exit and the processes started.
 */
const compileOverScript = Effect.fnUntraced(function* (answer: ProcessAnswer) {
  const started = yield* Ref.make<readonly StartedProcess[]>([]);

  const exit = yield* compileIn('/repository/packages/widgets').pipe(
    Effect.provideServiceEffect(BuildScripts, BuildScripts.make),
    Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, scriptedSpawner(started, Function.constant(answer))),
    Effect.exit,
  );

  return {
    exit,
    processes: yield* Ref.get(started),
  };
});

layer(NodeServices.layer)('Build scripts over npm', (it) => {
  it.effect("runs the script with npm in the workspace's folder, without the workflow's token", () => {
    return Effect.gen(function* () {
      const run = yield* compileOverScript(printing(''));

      assert.isTrue(Exit.isSuccess(run.exit));
      assert.deepStrictEqual(
        Array.map(run.processes, (process) => {
          return [process.line, process.cwd, process.env];
        }),
        [
          [
            'npm run --silent -- compile',
            Option.some('/repository/packages/widgets'),
            {
              extends: true,
              variables: {
                GH_TOKEN: undefined,
                GITHUB_TOKEN: undefined,
              },
            },
          ],
        ],
      );
    });
  });

  it.effect.each([
    {
      answer: failing('the compiler found an error\n'),
      message: '`npm run --silent -- compile` exited with 1: the compiler found an error',
      title: 'what the script printed where it fails',
    },
    {
      answer: {
        ...failing('(node:7) a deprecation warning\n'),
        stdout: 'src/widgets.ts(1,1): error TS2322\n',
      },
      message: '`npm run --silent -- compile` exited with 1: src/widgets.ts(1,1): error TS2322\n(node:7) a deprecation warning',
      title: 'both of what the script printed, since a compiler prints its errors to standard output',
    },
    {
      answer: signalled('SIGKILL'),
      message: '`npm run --silent -- compile` was stopped by SIGKILL before it finished.',
      title: 'the signal where one ended the script',
    },
  ])('fails with $title', ({ answer, message }) => {
    return Effect.gen(function* () {
      const { exit } = yield* compileOverScript(answer);
      const failure = Exit.findErrorOption(exit);

      assert.deepStrictEqual(
        Option.map(failure, (error) => {
          return [error._tag, error.message];
        }),
        Option.some(['BuildScriptFailed', message]),
      );
    });
  });

  it.effect('stops a script that outlasts its share of the build job, naming the input that gives it longer', () => {
    return Effect.gen(function* () {
      const { exit } = yield* compileOverScript(HANGING).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {
              GITHUB_ACTIONS: 'true',
              RELEASE_KIT_BUILD_ENDS: '480',
            },
          }),
        ),
        withRetriesElapsed,
      );

      const failure = Exit.findErrorOption(exit);

      assert.deepStrictEqual(
        Option.map(failure, (error) => {
          return [error.message, error.fix];
        }),
        Option.some([
          '`npm run --silent -- compile` had not finished after 3m and was stopped.',
          'Where the build needs longer, give the release workflow a higher `build-timeout`, then rerun it; where the command hangs, run it by hand to see what it waits for.',
        ]),
      );
    });
  });

  it.effect.each([
    {
      answer: HANGING,
      fix: 'Run it by hand to see what it waits for, then run release-kit again.',
      title: 'hangs',
    },
    {
      answer: signalled('SIGKILL'),
      fix: 'Run release-kit again; should the machine keep ending it, free some of its memory first.',
      title: 'is stopped by a signal',
    },
    {
      answer: failing('the compiler found an error\n'),
      fix: 'Run `npm run compile` in /repository/packages/widgets and correct what it reports, then run the command again.',
      title: 'fails',
    },
  ])("names a person's next step on their machine, no job and no `build-timeout`, where the script $title", ({ answer, fix }) => {
    return Effect.gen(function* () {
      const { exit } = yield* compileOverScript(answer).pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromEnv({
            env: {
              RELEASE_KIT_BUILD_ENDS: '480',
            },
          }),
        ),
        withRetriesElapsed,
      );

      const shown = Option.map(Exit.findErrorOption(exit), (error) => {
        return error.fix;
      });

      assert.deepStrictEqual(shown, Option.some(fix));
    });
  });

  it.effect('runs a script of the manifest with the installed npm, which writes into the workspace', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'package.json': {
          name: '@acme/widgets',
          scripts: {
            compile: 'echo built > widgets',
          },
        },
      });

      yield* compileIn(folder).pipe(Effect.provideServiceEffect(BuildScripts, BuildScripts.make));

      const built = yield* fileSystem.readFileString(path.join(folder, 'widgets'));

      assert.strictEqual(built, 'built\n');
    });
  });
});
