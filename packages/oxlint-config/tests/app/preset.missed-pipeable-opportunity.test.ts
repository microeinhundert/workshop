import { NodeServices } from '@effect/platform-node';
import { assert, describe, it, layer } from '@effect/vitest';
import { Array, Effect, pipe, type Predicate, Result, String } from 'effect';

import { HOUSE_PRESET } from '#src/app/preset.ts';
import { wrapperLintAll } from '#tests/helpers/wrapper-lint.ts';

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
  declare const maybe: Option.Option<number>;
  declare const values: readonly number[];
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
    expression: 'Option.map(Option.flatten(Option.some(maybe)), transform)',
    name: 'a unary call over Option.some of an identifier, which effecttsgo counts (#1523)',
  },
  {
    expression: 'Effect.map(Effect.exit(Effect.fromOption(maybe)), transform)',
    name: 'a unary call over Effect.fromOption of an identifier, which effecttsgo counts (#1523)',
  },
  {
    expression: 'Effect.map(Stream.runCollect(Stream.fromIterable(values)), transform)',
    name: 'a unary call over Stream.fromIterable of an identifier (#1523)',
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
 * One probe of the ownership table: the module that holds it, and what its report must be.
 */
interface Probe {
  readonly holds: Predicate.Predicate<string>;
  readonly name: string;
  readonly source: string;
}

/**
 * How many diagnostics of the two rules that own a nest the printed report holds.
 */
const nestReports = (output: string): number => {
  return pipe(
    output,
    String.split('\n'),
    Array.filter((line) => {
      return String.includes(line, 'Error/effecttsgo(missed-pipeable-opportunity)') || String.includes(line, 'Error/house(prefer-pipe)');
    }),
    Array.length,
  );
};

/**
 * Every probe of the ownership table, one module each, which `wrapperLintAll` lints in a single run (about 1.5 s,
 * whatever the number of probes): a nest of calls that take their subject alone is `effecttsgo`'s, a nest of data-first
 * calls is `house/prefer-pipe`'s, and a mixed nest gets one report of the two in total.
 */
const PROBES: readonly Probe[] = [
  {
    holds: (report) => {
      return String.includes(report, 'effecttsgo(missed-pipeable-opportunity)') && !String.includes(report, 'house(prefer-pipe)');
    },
    name: 'a nest of calls that take their subject alone is reported once, by effecttsgo',
    source: UNARY_NEST,
  },
  {
    holds: (report) => {
      return String.includes(report, 'house(prefer-pipe)') && !String.includes(report, 'missed-pipeable-opportunity');
    },
    name: 'a nest of data-first calls is reported once, by house/prefer-pipe',
    source: DATA_FIRST_NEST,
  },
  ...Array.map(MIXED_NESTS, ({ expression, name }): Probe => {
    return {
      holds: (report) => {
        return nestReports(report) === 1;
      },
      name: `${name} is reported once in total, by one of the two rules`,
      source: moduleOf('Effect, HashMap, HashSet, Option, Stream', expression),
    };
  }),
];

describe('the missed-pipeable-opportunity entry of the preset', () => {
  it('is an error, the owner of the nested form', () => {
    assert.strictEqual(HOUSE_PRESET.rules?.['effecttsgo/missed-pipeable-opportunity'], 'error');
  });

  layer(NodeServices.layer)('run through the effect-tsgo wrapper, the only seam that loads the effecttsgo plugin', (wrapped) => {
    wrapped.effect(
      'gives every probe of the ownership table its report, in one run',
      () => {
        return Effect.gen(function* () {
          const { outputs } = yield* wrapperLintAll(
            Array.map(PROBES, ({ source }) => {
              return source;
            }),
          );

          const failing = Array.filterMap(Array.zip(PROBES, outputs), ([{ holds, name }, report]) => {
            if (holds(report)) {
              return Result.failVoid;
            }

            return Result.succeed(`${name}; its report:\n${report}`);
          });

          assert.deepStrictEqual(failing, []);
        });
      },
      60_000,
    );
  });
});
