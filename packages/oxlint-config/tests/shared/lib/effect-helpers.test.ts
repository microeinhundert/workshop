import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Context, Duration, Effect, Filter, Function, HashMap, HashSet, Layer, Option, Order, pipe, Predicate, Record, Result, Tuple } from 'effect';

import { CONFIGURED_DUALS, DUAL_THRESHOLDS, FIRST_ARGUMENTS, FUNCTION_ARGUMENTS, NUMBER_ARGUMENTS, STRING_ARGUMENTS, UNARY_STEPS } from '#src/shared/lib/effect-helpers.ts';
import { installedHelpers } from '#src/shared/lib/effect-installed-helpers.ts';
import type { Classification } from '#src/shared/lib/effect-signatures.ts';
import { countedDuals, type Numbered, returnsConfiguredDual, returnsFunction, runtimeExport, runtimeModules } from '#tests/helpers/effect-runtime-probe.ts';

/**
 * The classification of every helper, by `Module.helper`.
 */
type ClassificationsByName = {
  readonly [Key in string]: Classification;
};

/**
 * The helpers of the installed Effect, read from its syntax trees once for the suite.
 */
class HelperClassifications extends Context.Service<HelperClassifications, ClassificationsByName>()('@microeinhundert/oxlint-config/tests/shared/lib/effect-helpers.test/HelperClassifications') {}

/**
 * How long the suite waits for the syntax trees of every module of Effect, which takes seconds on a loaded machine.
 */
const PARSE_TIMEOUT = Duration.minutes(2);

/**
 * How long a case that imports the modules of Effect it checks may take, which is seconds on a loaded machine (a root
 * check runs every package's tests at once).
 */
const IMPORT_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The data modules whose helpers are pure, so that every export of them can be called with a sentinel.
 */
const PURE_MODULES: readonly string[] = ['Array', 'BigInt', 'Boolean', 'Chunk', 'DateTime', 'Duration', 'Equivalence', 'Function', 'HashMap', 'HashSet', 'Iterable', 'Number', 'Option', 'Order', 'Predicate', 'Record', 'Result', 'String', 'Struct', 'Tuple'];

/**
 * The listed dual helpers a sentinel does not tell apart at runtime, with the reason: `withSpan` decides by `typeof
 * arguments[0] !== "string"`, so a sentinel in the place of the name is the data, and the others take a semaphore or a
 * command name first and dispatch on it.
 */
const SENTINEL_EXEMPT: readonly string[] = ['Effect.withSpan', 'Effect.withSpanScoped', 'Layer.withSpan', 'Semaphore.withPermit', 'Semaphore.withPermits', 'Semaphore.withPermitsIfAvailable', 'process.ChildProcess.make'];

/**
 * The configured duals that take a Schema as their configuration, which a sentinel does not stand in for: they build their
 * codec from it as they are called.
 */
const SCHEMA_CONFIGURED: readonly string[] = ['http.HttpClientRequest.schemaBodyJson', 'http.Multipart.schemaJson'];

/**
 * Helpers that return a type literal of two call signatures that only overload one call, not a dual that takes its data
 * first or last.
 */
const OVERLOADED_ONLY: readonly string[] = ['Schema.Class', 'Schema.Error', 'Schema.TaggedClass', 'Schema.TaggedError', 'http-api.HttpApiEndpoint.make', 'reactivity.Atom.fnSync'];

/**
 * The entries of a table of numbers, sorted by name.
 */
const sortedEntries = (table: HashMap.HashMap<string, number>): Numbered => {
  return pipe(
    HashMap.toEntries(table),
    Array.sortWith(([name]: readonly [string, number]) => {
      return name;
    }, Order.String),
  );
};

/**
 * The numbers the classifications of the helpers give, sorted by name.
 */
const numbersWhere = (helpers: ClassificationsByName, pick: (helper: Classification) => Option.Option<number>): Numbered => {
  return pipe(
    Record.toEntries(helpers),
    Array.flatMap(([name, helper]) => {
      return Option.toArray(
        Option.map(pick(helper), (value) => {
          return Tuple.make(name, value);
        }),
      );
    }),
    Array.sortWith(([name]: readonly [string, number]) => {
      return name;
    }, Order.String),
  );
};

/**
 * The names of the helpers a classification selects, sorted.
 */
const namesWhere = (helpers: ClassificationsByName, keep: Predicate.Predicate<Classification>): readonly string[] => {
  return pipe(Record.keys(Record.filter(helpers, keep)), Array.sort(Order.String));
};

layer(Layer.provideMerge(Layer.effect(HelperClassifications, installedHelpers), NodeServices.layer), {
  timeout: PARSE_TIMEOUT,
})('effect-helpers', (it) => {
  it.effect('lists every dual helper of the installed Effect with the arguments that make its call data-first', () => {
    return Effect.gen(function* () {
      const helperClassifications = yield* HelperClassifications;

      assert.deepStrictEqual(
        sortedEntries(DUAL_THRESHOLDS),
        numbersWhere(helperClassifications, (helper) => {
          return helper.threshold;
        }),
      );
    });
  });

  it.effect('lists the helpers that tell a function argument from the options of the data-last form', () => {
    return Effect.gen(function* () {
      const helperClassifications = yield* HelperClassifications;

      assert.deepStrictEqual(
        sortedEntries(FUNCTION_ARGUMENTS),
        numbersWhere(helperClassifications, (helper) => {
          return helper.functionAt;
        }),
      );
    });
  });

  it.effect('lists the helpers whose string or number argument tells the data-first form from the data-last one', () => {
    return Effect.gen(function* () {
      const helperClassifications = yield* HelperClassifications;

      assert.deepStrictEqual(
        sortedEntries(STRING_ARGUMENTS),
        numbersWhere(helperClassifications, (helper) => {
          return helper.stringAt;
        }),
      );
      assert.deepStrictEqual(
        sortedEntries(NUMBER_ARGUMENTS),
        numbersWhere(helperClassifications, (helper) => {
          return helper.numberAt;
        }),
      );
    });
  });

  it.effect('lists the helpers whose first argument is their data and the unary helpers that are a pipe step', () => {
    return Effect.gen(function* () {
      const helperClassifications = yield* HelperClassifications;

      const firstArguments = namesWhere(helperClassifications, (helper) => {
        return helper.firstArgument;
      });

      const unary = namesWhere(helperClassifications, (helper) => {
        return helper.unary;
      });

      assert.deepStrictEqual(Array.sort(Array.fromIterable(FIRST_ARGUMENTS), Order.String), firstArguments);
      assert.deepStrictEqual(Array.sort(Array.fromIterable(UNARY_STEPS), Order.String), unary);
    });
  });

  it.effect('lists the helpers that take their configuration first and return a dual', () => {
    return Effect.gen(function* () {
      const helperClassifications = yield* HelperClassifications;

      const configured = namesWhere(helperClassifications, (helper) => {
        return helper.configured;
      });

      assert.deepStrictEqual(Array.sort(Array.fromIterable(CONFIGURED_DUALS), Order.String), configured);
      assert.isTrue(HashSet.has(CONFIGURED_DUALS, 'Option.containsWith'));
      assert.isTrue(HashSet.has(CONFIGURED_DUALS, 'Order.min'));
    });
  });

  it.effect('lists no helper that only overloads one call as a configured dual, and each member returns a dual at runtime', () => {
    return Effect.gen(function* () {
      const members = Array.fromIterable(CONFIGURED_DUALS);
      const runtime = yield* runtimeModules(members);

      const notDual = Array.filter(members, (name) => {
        return !Array.contains(SCHEMA_CONFIGURED, name) && !returnsConfiguredDual(runtimeExport(runtime, name));
      });

      assert.deepStrictEqual(notDual, []);

      Array.forEach(OVERLOADED_ONLY, (name) => {
        assert.isFalse(HashSet.has(CONFIGURED_DUALS, name));
      });
    });
  });

  it.effect(
    'names only functions the installed Effect exports, and each dual returns a function from one argument fewer',
    () => {
      return Effect.gen(function* () {
        const listed = [...HashMap.keys(DUAL_THRESHOLDS), ...HashMap.keys(FUNCTION_ARGUMENTS), ...HashMap.keys(STRING_ARGUMENTS), ...HashMap.keys(NUMBER_ARGUMENTS), ...CONFIGURED_DUALS, ...FIRST_ARGUMENTS, ...UNARY_STEPS];
        const runtime = yield* runtimeModules(listed);

        const missing = Array.filter(listed, (name) => {
          return !Predicate.isFunction(runtimeExport(runtime, name));
        });

        const notCurried = pipe(
          HashMap.toEntries(DUAL_THRESHOLDS),
          Array.filter(([name]) => {
            return !Array.contains(SENTINEL_EXEMPT, name);
          }),
          Array.filterMap((dual) => {
            return pipe(
              dual,
              Filter.fromPredicate(([name, threshold]) => {
                return !Option.getOrElse(returnsFunction(runtimeExport(runtime, name), threshold - 1), Function.constFalse);
              }),
              Result.map(([name]) => {
                return name;
              }),
            );
          }),
        );

        assert.deepStrictEqual(missing, []);
        assert.deepStrictEqual(notCurried, []);
      });
    },
    IMPORT_TIMEOUT,
  );

  it.effect(
    'lists every dual of the pure data modules whose arity the installed Effect counts',
    () => {
      return Effect.gen(function* () {
        const runtime = yield* runtimeModules(
          Array.map(PURE_MODULES, (module) => {
            return `${module}.x`;
          }),
        );

        const counted = countedDuals(runtime);

        assert.isAbove(counted.length, 300);
        assert.deepStrictEqual(
          counted,
          Array.filter(sortedEntries(DUAL_THRESHOLDS), ([name]) => {
            return Array.some(counted, ([countedName]) => {
              return countedName === name;
            });
          }),
        );
      });
    },
    IMPORT_TIMEOUT,
  );

  it('lists the helpers the house rules and the audit name, whatever the parser reads', () => {
    const expected: Numbered = [
      ['Option.liftPredicate', 2],
      ['Effect.catch', 2],
      ['Stream.catch', 2],
      ['Effect.let', 3],
      ['Array.let', 3],
      ['Option.let', 3],
      ['Result.let', 3],
      ['Stream.let', 3],
      ['Option.getOrElse', 2],
      ['Array.reduce', 3],
      ['Array.replicate', 2],
      ['Iterable.replicate', 2],
      ['Boolean.match', 2],
      ['Predicate.implies', 2],
      ['Record.fromIterableBy', 2],
      ['Stream.mergeAll', 2],
      ['Effect.forEach', 3],
      ['Effect.fromOption', 2],
      ['Effect.zip', 3],
    ];

    assert.deepStrictEqual(
      Array.map(expected, ([name]) => {
        return HashMap.get(DUAL_THRESHOLDS, name);
      }),
      Array.map(expected, ([, threshold]) => {
        return Option.some(threshold);
      }),
    );
    assert.deepStrictEqual(HashMap.get(FUNCTION_ARGUMENTS, 'Effect.forEach'), Option.some(1));
  });
});
