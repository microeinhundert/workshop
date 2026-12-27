import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { checkoutAt, hookInputOf, inMemorySessionState, preToolUse, runHook } from '@microeinhundert/harness-kit/testing';
import { Array, Effect, FileSystem, Layer, Order, Path, pipe, Result, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { harnessKitDist } from '#src/shared/lib/harness-kit-sources.ts';
import { CASE_TIMEOUT } from '#tests/helpers/repository-messages.ts';

/**
 * The folder of the guides' examples, below this package.
 */
const EXAMPLES = 'examples';

/**
 * The folder the stand-in calls work in.
 */
const REPOSITORY = '/work/repository';

/**
 * Every example configuration of the guides, `*.config.ts` below the examples folder, by its absolute path.
 */
const exampleConfigs = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const files = yield* fileSystem.readDirectory(EXAMPLES, {
    recursive: true,
  });

  return pipe(
    files,
    Array.filterMap((file) => {
      if (!pipe(file, String.endsWith('.config.ts'))) {
        return Result.failVoid;
      }

      return Result.succeed(path.resolve(EXAMPLES, file));
    }),
    Array.sort(Order.String),
  );
});

layer(Layer.merge(NodeServices.layer, inMemorySessionState([checkoutAt(REPOSITORY, 'feature/docs')])), {
  buildPerTest: true,
})('The code examples of the guides, run', (it) => {
  it.effect(
    'load as the hook loads them: a prompt gets no notice of an invalid configuration, and a call goes through',
    () => {
      return Effect.gen(function* () {
        const configs = yield* exampleConfigs;

        const runs = yield* Effect.forEach(
          configs,
          Effect.fnUntraced(function* (config: string) {
            const run = yield* runHook(config, preToolUse('touch notes.txt'));
            const prompt = yield* runHook(config, hookInputOf('UserPromptSubmit'));
            // A broken configuration no longer refuses a call: the session start and each prompt carry a notice
            // instead, and every notice (invalid, unloadable, loosened, not found) names the configuration's path.
            const notice = pipe(prompt.stdout, String.includes(config)) ? prompt.stdout : '';

            return `${config}: ${run.exitCode} ${run.stderr}${notice}`;
          }),
          {
            concurrency: 1,
          },
        );

        assert.isAbove(configs.length, 4);
        assert.deepStrictEqual(
          runs,
          Array.map(configs, (config) => {
            return `${config}: 0 `;
          }),
        );
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "refuses a forced push through the external Policy's executable, and lets other calls through",
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const config = path.resolve(EXAMPLES, 'guides', 'external-policy.config.ts');
        const forced = yield* runHook(config, preToolUse('git push --force origin main'));
        const plain = yield* runHook(config, preToolUse('git push origin feature/docs'));

        assert.strictEqual(forced.exitCode, 2);
        assert.include(forced.stderr, 'A forced push rewrites history others build on.');
        assert.strictEqual(plain.exitCode, 0);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    "answers harness-kit tracker through the tracker adapter's executable, as the guide shows",
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const dist = yield* harnessKitDist;

        const shown = yield* runProcess(
          ChildProcess.make('node', [path.join(dist, 'cli.mjs'), 'tracker', 'show', 'OPS-1', '--config', path.resolve(EXAMPLES, 'guides', 'external-tracker.config.ts')], {
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
        );

        assert.strictEqual(shown.exitCode, 0, shown.stderr);
        assert.include(shown.stdout, '# OPS-1 Rotate the staging certificates');
        assert.include(shown.stdout, '| Status | In Progress (in_progress) |');
        assert.include(shown.stdout, 'The certificates expire on Friday.');
      });
    },
    CASE_TIMEOUT,
  );
});
