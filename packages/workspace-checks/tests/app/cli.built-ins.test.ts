import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Schema } from 'effect';

import { BUILT_IN_CONSTRUCTORS } from '#src/features/config/model/built-in-constructors.ts';
import { DESCRIBED_CASES } from '#tests/helpers/built-in-cases.ts';
import { OPTION_CASES } from '#tests/helpers/built-in-option-cases.ts';
import { binRepository, runBin } from '#tests/helpers/bundled-bin.ts';

/**
 * Reads the Violations `check --json` printed, as far as the tests look into them.
 */
const decodeViolations = Schema.decodeUnknownEffect(
  Schema.fromJsonString(
    Schema.Struct({
      violations: Schema.Array(
        Schema.Struct({
          entry: Schema.String,
          subject: Schema.String,
        }),
      ),
    }),
  ),
);

/**
 * One case per built-in constructor, in their order.
 */
const BUILT_IN_CASES = [...DESCRIBED_CASES, ...OPTION_CASES];

// Each case runs the bin in a repository of its own, so the cases run side by side.
layer(NodeServices.layer, {
  concurrent: true,
})('Bundled bin with each built-in constructor', (it) => {
  it.effect('has a case for every built-in constructor, in their order', () => {
    return Effect.sync(() => {
      assert.deepStrictEqual(
        Array.map(BUILT_IN_CASES, (testCase) => {
          return testCase.constructor;
        }),
        Array.map(BUILT_IN_CONSTRUCTORS, (builtIn): string => {
          return builtIn.name;
        }),
      );
    });
  });

  it.effect.each(BUILT_IN_CASES)('runs $constructor as configured, reporting its Violations under the entry id', ({ config, constructor, entry, expected, files, id }) => {
    return Effect.gen(function* () {
      const root = yield* binRepository({
        ...files,
        'workspace-checks.config.json': {
          ...config,
          checks: [
            {
              ...entry,
              id,
              use: constructor,
            },
          ],
        },
      });

      const run = yield* runBin(root, ['check', '--json']);

      // Exit code 1 is Violations; a configuration the bin cannot use exits with 2 and says why on standard error.
      assert.strictEqual(run.exitCode, 1, run.stderr);
      const report = yield* decodeViolations(run.stdout);

      const found = Array.map(report.violations, (violation) => {
        return `${violation.entry}: ${violation.subject}`;
      });

      assert.deepStrictEqual(found, expected);
    });
  });
});
