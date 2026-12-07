import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, FileSystem } from 'effect';

import { wrapperLint, wrapperLintAll } from '#tests/helpers/wrapper-lint.ts';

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
    'removes its own fixture folder when the call ends',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;

        const { output } = yield* wrapperLint(PROVIDED);
        const folder = /(tests\/lint-probe-[^/\s]+)\/probe-0\.ts/u.exec(output)?.[1];

        assert.isDefined(folder);
        const exists = yield* fileSystem.exists(folder ?? '');

        assert.isFalse(exists);
      });
    },
    60_000,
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
