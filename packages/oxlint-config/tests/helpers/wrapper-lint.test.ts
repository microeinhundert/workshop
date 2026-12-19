import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';
import { LINT_SHUTDOWN_GRACE, wrapperLint, wrapperLintAll, writeFixtures } from '#tests/helpers/wrapper-lint.ts';

/**
 * A module whose piped provide of a layer `effecttsgo/strict-effect-provide` reports.
 */
const PROVIDED = `
  import { Effect, Layer } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.void.pipe(Effect.provide(Layer.empty));
`;

/**
 * The same module without the provide, which the rule leaves alone.
 */
const WITHOUT_PROVIDE = `
  import { Effect } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.void;
`;

layer(NodeServices.layer)('wrapperLint', (it) => {
  it.effect(
    'lints each of two calls that run at once in a fixture of its own, so neither sees the other module',
    () => {
      return Effect.gen(function* () {
        const [reported, clean] = yield* Effect.all([wrapperLint(PROVIDED), wrapperLint(WITHOUT_PROVIDE)], {
          concurrency: 'unbounded',
        });

        assert.include(reported.output, 'effecttsgo(strict-effect-provide)');
        assert.notInclude(clean.output, 'strict-effect-provide');
      });
    },
    120_000,
  );

  it.effect(
    'reports nothing about its fixture folder itself, so a clean module lints clean',
    () => {
      return Effect.gen(function* () {
        const { output } = yield* wrapperLint('/**\n * A count.\n */\nexport const COUNT = 1;\n');

        assert.notInclude(output, 'package-layout');
      });
    },
    60_000,
  );

  it.effect(
    'resolves a specifier mapped to one of its modules, as the module itself imports it',
    () => {
      return Effect.gen(function* () {
        const { output } = yield* wrapperLintAll([WITHOUT_PROVIDE, "import { program } from '#src/app/lint/example.ts';\n\nexport const again = program;\n"], {
          imports: {
            '#src/app/lint/example.ts': 0,
          },
        });

        assert.notInclude(output, 'TS2307');
      });
    },
    60_000,
  );

  it.effect(
    'removes its own fixture folder when the call ends',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const { output } = yield* wrapperLint(PROVIDED);
        const folder = /(tests\/\.lint-probe-[^/\s]+)\/probe-0\.ts/u.exec(output)?.[1];

        assert.isDefined(folder);
        const exists = yield* fileSystem.exists(folder ?? '');

        assert.isFalse(exists);
      });
    },
    60_000,
  );

  it.effect(
    'writes its fixture folder where a lint of the package does not walk, so a lint running beside it never lists a module that may vanish',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const [fixture] = yield* writeFixtures([PROVIDED]);
        const folder = path.dirname(fixture ?? '');

        // Only the fixture folder is read from the report: the walk covers all of `tests`, whose other files may carry
        // a lint error of their own, which lint reports and this test is not about.
        const { stderr, stdout } = yield* toolRun(
          ChildProcess.make('effect-tsgo', ['--tsrs-lint', 'vp', 'lint', '--format', 'unix', 'tests'], {
            cwd: path.resolve('.'),
            forceKillAfter: LINT_SHUTDOWN_GRACE,
            stdin: 'ignore',
          }),
        );

        const output = String.concat(stdout, stderr);

        assert.notInclude(output, folder);
      });
    },
    120_000,
  );

  it.effect(
    'lints several modules in one run and gives each its own lines of the report',
    () => {
      return Effect.gen(function* () {
        const { outputs } = yield* wrapperLintAll([PROVIDED, WITHOUT_PROVIDE, PROVIDED]);

        assert.lengthOf(outputs, 3);
        assert.include(outputs[0], 'effecttsgo(strict-effect-provide)');
        assert.notInclude(outputs[1], 'strict-effect-provide');
        assert.include(outputs[2], 'effecttsgo(strict-effect-provide)');
      });
    },
    60_000,
  );
});
