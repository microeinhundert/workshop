import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, String } from 'effect';

import { hookPayloadOf, preToolUse } from '#src/features/testing/lib/hook-payloads.ts';
import { runBundledBinIn } from '#tests/helpers/bundled-bin.ts';
import { repositoryConfigProject } from '#tests/helpers/repository-files.ts';

/**
 * What the repository's `es-module-commands` Policy answers a refused command with.
 */
const COMMONJS_REASON = 'This command runs CommonJS, and the repository writes ES modules only.';

/**
 * How long a case may run: one bundled hook run per command, under a configuration that loads the kit and its Effect.
 */
const CASE_TIMEOUT = 120_000;

/**
 * Commands that run CommonJS: `node -p` or `--print`, `require` in an inline `node -e`, a `.cjs` file, at the start of
 * the line or after a separator, a pipe, `$(` or a backtick, behind a variable prefix or a wrapper.
 */
const COMMONJS_COMMANDS = [
  'node -p 1',
  'node --print 1',
  'cd x && node -p 1',
  'echo x | node -p 1',
  `node -e "require('fs')"`,
  'node x.cjs',
  `node --no-warnings -e "require.resolve('x')"`,
  'echo $(node -p 1)',
  'a;node --print 1',
  'ls\nnode x.cjs',
  'env node -p 1',
  'FOO=1 node -p 1',
  'time node -p 1',
  'echo `node -p 1`',
  'node "x.cjs"',
];

/**
 * Commands that run ES modules only.
 */
const MODULE_COMMANDS = [`node --input-type=module -e "require('fs')"`, `node --input-type=module -e 'console.log(1)'`, 'node scratch.mjs', 'mkdir -p dir && node a.mjs'];

/**
 * Commands that run ES modules only, where a later command of the line, or text that names `node`, holds what the
 * Policy looks for (#2333). The repository's `harness.config.ts` refuses them today; once its patterns stop at the end
 * of the `node` command, the case passes and its `fails` mark goes.
 */
const MISREAD_COMMANDS = ['node a.mjs; mkdir -p dir', 'echo "$IN" | node --cpu-prof cli.mjs hook; mkdir -p $S', 'grep -n "node -p" harness.config.ts', 'node a.mjs && cp a.cjs b', 'node a.mjs\nmkdir -p dir', 'node a.mjs\ncp a.cjs b'];

/**
 * Whether the repository's configuration refuses each command as CommonJS, answering a `PreToolUse` call of it in a
 * project that holds a copy of the configuration.
 */
const refusedAsCommonJs = Effect.fnUntraced(function* (commands: readonly string[]) {
  const project = yield* repositoryConfigProject();

  return yield* Effect.forEach(
    commands,
    Effect.fnUntraced(function* (command: string) {
      const run = yield* runBundledBinIn(project, ['hook', 'PreToolUse'], hookPayloadOf(preToolUse(command)));

      return run.exitCode === 2 && String.includes(run.stderr, COMMONJS_REASON);
    }),
    {
      concurrency: 1,
    },
  );
});

/**
 * The given number of the same answer.
 */
const all = (count: number, refused: boolean) => {
  return Array.replicate(refused, count);
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})("The repository's es-module-commands Policy", (it) => {
  it.effect(
    'refuses a command that runs CommonJS, wherever the line runs it',
    () => {
      return Effect.gen(function* () {
        const refused = yield* refusedAsCommonJs(COMMONJS_COMMANDS);

        assert.deepStrictEqual(refused, all(COMMONJS_COMMANDS.length, true));
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'lets a command that runs ES modules pass',
    () => {
      return Effect.gen(function* () {
        const refused = yield* refusedAsCommonJs(MODULE_COMMANDS);

        assert.deepStrictEqual(refused, all(MODULE_COMMANDS.length, false));
      });
    },
    CASE_TIMEOUT,
  );

  // Expected to fail until the owner's patch of `runsCommonJs` (#2333) lands: then remove `.fails`.
  it.effect.fails(
    'lets a command pass whose later command or quoted text only looks like CommonJS',
    () => {
      return Effect.gen(function* () {
        const refused = yield* refusedAsCommonJs(MISREAD_COMMANDS);

        assert.deepStrictEqual(refused, all(MISREAD_COMMANDS.length, false));
      });
    },
    CASE_TIMEOUT,
  );
});
