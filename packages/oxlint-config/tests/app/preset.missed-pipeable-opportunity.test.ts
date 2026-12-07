import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { Array, Effect, pipe, String } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { wrapperLint } from '#tests/helpers/wrapper-lint.ts';

/**
 * A module with Effect calls that take their subject alone nested inside-out, which `effecttsgo` reports as a missed
 * pipeable opportunity and `house/prefer-pipe` leaves to it.
 */
const UNARY_NEST = `
  import { Effect } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.exit(Effect.scoped(Effect.succeed(1)));
`;

/**
 * A module with three data-first Effect calls nested inside-out, which `effecttsgo` does not report and
 * `house/prefer-pipe` does.
 */
const DATA_FIRST_NEST = `
  import { Effect } from 'effect';

  /**
   * A program.
   */
  export const program = Effect.map(Effect.map(Effect.map(Effect.succeed(1), (value) => value + 1), (value) => value + 1), (value) => value + 1);
`;

/**
 * A module that declares what a nest needs and exports the nest, so a shape is written once and the probe types it.
 */
const moduleOf = (imports: string, expression: string): string => {
  return `
  import { ${imports} } from 'effect';

  declare const task: Effect.Effect<number>;
  declare const value: number;
  declare const transform: (input: unknown) => number;
  declare const map: HashMap.HashMap<string, number>;
  declare const set: HashSet.HashSet<number>;

  /**
   * A program.
   */
  export const program = ${expression};
`;
};

/**
 * The nests of calls that are neither all unary nor all data-first, which `house/prefer-pipe` leaves to
 * `effecttsgo/missed-pipeable-opportunity` (`isOwnedByLanguageService`), each with the report it must get: one
 * diagnostic of the two rules in total.
 */
const MIXED_NESTS: readonly {
  readonly expression: string;
  readonly name: string;
}[] = [
  {
    expression: 'Effect.map(Effect.exit(Effect.scoped(task)), transform)',
    name: 'two unary calls under a data-first one',
  },
  {
    expression: 'Effect.exit(Effect.map(Effect.scoped(task), transform))',
    name: 'a data-first call between two unary calls',
  },
  {
    expression: 'Effect.map(Effect.scoped(Effect.map(Effect.exit(task), transform)), transform)',
    name: 'two unary calls apart, between data-first calls',
  },
  {
    expression: 'Effect.map(Effect.exit(Effect.succeed(value)), transform)',
    name: 'a unary call over a constructor of an identifier (#1513)',
  },
  {
    expression: 'HashMap.endMutation(HashMap.beginMutation(map))',
    name: 'two unary calls over a HashMap',
  },
  {
    expression: 'HashSet.endMutation(HashSet.beginMutation(set))',
    name: 'two unary calls over a HashSet',
  },
];

/**
 * How many diagnostics of the two rules that own a nest the printed report holds.
 */
const nestReports = (output: string): number => {
  return pipe(
    output,
    String.split('\n'),
    Array.filter((line) => {
      return String.includes(line, 'error effecttsgo(missed-pipeable-opportunity)') || String.includes(line, 'error house(prefer-pipe)');
    }),
    Array.length,
  );
};

describe('the missed-pipeable-opportunity entry of the preset', () => {
  it('is an error, the owner of the nested form', () => {
    assert.strictEqual(HOUSE_PRESET.rules?.['effecttsgo/missed-pipeable-opportunity'], 'error');
  });

  layer(NodeServices.layer)('run through the effect-tsgo wrapper, the only seam that loads the effecttsgo plugin', (wrapped) => {
    wrapped.effect(
      'reports a nest of calls that take their subject alone once, as effecttsgo(missed-pipeable-opportunity)',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(UNARY_NEST);

          assert.include(run.output, 'effecttsgo(missed-pipeable-opportunity)');
          assert.notInclude(run.output, 'house(prefer-pipe)');
        });
      },
      60_000,
    );

    wrapped.effect(
      'reports a nest of data-first calls once, as house(prefer-pipe)',
      () => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(DATA_FIRST_NEST);

          assert.include(run.output, 'house(prefer-pipe)');
          assert.notInclude(run.output, 'missed-pipeable-opportunity');
        });
      },
      60_000,
    );

    wrapped.effect.each(MIXED_NESTS)(
      'reports $name once in total, by one of the two rules',
      ({ expression }) => {
        return Effect.gen(function* () {
          const run = yield* wrapperLint(moduleOf('Effect, HashMap, HashSet', expression));

          assert.strictEqual(nestReports(run.output), 1, run.output);
        });
      },
      60_000,
    );
  });
});
