import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Context, Duration, Effect, Filter, Function, HashMap, Layer, Option, Order, pipe, Predicate, Record, Result, String, Tuple } from 'effect';

import { DUAL_THRESHOLDS, FIRST_ARGUMENTS, FUNCTION_ARGUMENTS, NUMBER_ARGUMENTS, STRING_ARGUMENTS, UNARY_STEPS } from '#src/shared/lib/effect-helpers.ts';
import { installedHelpers, splitName } from '#src/shared/lib/effect-installed-helpers.ts';
import { HELPER_PACKAGES } from '#src/shared/lib/effect-packages.ts';
import type { Classification } from '#src/shared/lib/effect-signatures.ts';

/**
 * The helpers of the installed Effect, read from its syntax trees once for the suite.
 */
class HelperClassifications extends Context.Service<HelperClassifications, Record.ReadonlyRecord<string, Classification>>()('@studio/oxlint-config/tests/shared/lib/effect-helpers.test/HelperClassifications') {}

/**
 * How long the suite waits for the syntax trees of every module of Effect, which takes seconds on a loaded machine.
 */
const PARSE_TIMEOUT = Duration.minutes(2);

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
 * The most arguments the runtime probe passes.
 */
const MAX_PROBE = 5;

/**
 * An argument no helper accepts as anything: calling a helper with it runs the data-first form only when the helper
 * counts its arguments, and the data-first form fails or returns what is no function on it.
 */
const SENTINEL = Symbol('sentinel');

/**
 * A helper of the installed Effect at runtime, as far as the probe calls it: with sentinels, returning what it returns.
 */
type Callable = (...sentinels: readonly symbol[]) => boolean | Callable | null | number | object | string | undefined;

/**
 * The exports of a module of the installed Effect.
 */
type Exports = Record.ReadonlyRecord<string, Callable | undefined>;

/**
 * A helper with the number the table or the runtime gives it.
 */
type Numbered = readonly (readonly [string, number])[];

/**
 * The entries of a table of numbers, sorted by name.
 */
const sortedEntries = (table: HashMap.HashMap<string, number>): Numbered => {
  return pipe(
    HashMap.toEntries(table),
    Array.sort(
      Order.mapInput(Order.String, ([name]: readonly [string, number]) => {
        return name;
      }),
    ),
  );
};

/**
 * The numbers the classifications of the helpers give, sorted by name.
 */
const numbersWhere = (helpers: Record.ReadonlyRecord<string, Classification>, pick: (helper: Classification) => Option.Option<number>): Numbered => {
  return pipe(
    Record.toEntries(helpers),
    Array.flatMap(([name, helper]) => {
      return Option.toArray(
        Option.map(pick(helper), (value) => {
          return Tuple.make(name, value);
        }),
      );
    }),
    Array.sort(
      Order.mapInput(Order.String, ([name]: readonly [string, number]) => {
        return name;
      }),
    ),
  );
};

/**
 * The names of the helpers a classification selects, sorted.
 */
const namesWhere = (helpers: Record.ReadonlyRecord<string, Classification>, keep: Predicate.Predicate<Classification>): readonly string[] => {
  return pipe(Record.keys(Record.filter(helpers, keep)), Array.sort(Order.String));
};

/**
 * What a module of the tables imports from at runtime: `effect/Array`, `effect/http/HttpClient`, or for a module of
 * another package (`@effect/ui/Command`, `@effect/ui/html.Html`) its own path.
 */
const importSpecifier = (module: string): string => {
  const isOwned = Array.some(HELPER_PACKAGES, ({ prefix }) => {
    return prefix !== '' && pipe(module, String.startsWith(prefix));
  });

  return pipe(isOwned ? module : `effect/${module}`, String.replaceAll('.', '/'));
};

/**
 * The exports of every module that the names belong to, imported at runtime.
 */
const runtimeModules = (names: readonly string[]): Effect.Effect<Record.ReadonlyRecord<string, Exports>> => {
  return pipe(
    names,
    Array.map((name) => {
      return splitName(name)[0];
    }),
    Array.dedupe,
    Effect.forEach(
      (module) => {
        return Effect.promise((): Promise<Exports> => {
          return import(importSpecifier(module));
        }).pipe(
          Effect.map((exports) => {
            return Tuple.make(module, exports);
          }),
        );
      },
      {
        concurrency: 'unbounded',
      },
    ),
    Effect.map(Record.fromEntries),
  );
};

/**
 * Whether a runtime helper returns a function when called with a number of sentinels, none when it throws.
 */
const returnsFunction = (helper: Callable | undefined, count: number): Option.Option<boolean> => {
  const attempt = Option.liftThrowable((callable: Callable) => {
    return Predicate.isFunction(callable(...Array.replicate(SENTINEL, count)));
  });

  return Option.flatMap(Option.fromNullishOr(helper), attempt);
};

/**
 * The fewest sentinels that make a helper run its data-first form: the count from which the call no longer returns a
 * function, or none when it never stops returning one.
 */
const flipsAt = (helper: Callable | undefined): Option.Option<number> => {
  return Array.findFirst(Array.range(1, MAX_PROBE), (count) => {
    return !Option.getOrElse(returnsFunction(helper, count), Function.constFalse);
  });
};

/**
 * The runtime export a `Module.helper` name stands for.
 */
const runtimeExport = (runtime: Record.ReadonlyRecord<string, Exports>, name: string): Callable | undefined => {
  const [module, helper] = splitName(name);

  return pipe(runtime, Record.get(module), Option.flatMap(Record.get(helper)), Option.getOrUndefined);
};

/**
 * The helpers of the pure data modules that the installed Effect runs as a data-first form from some number of arguments
 * on, with that number, sorted by name.
 */
const countedDuals = (runtime: Record.ReadonlyRecord<string, Exports>): Numbered => {
  return pipe(
    Record.toEntries(runtime),
    Array.flatMap(([module, exports]) => {
      return Array.flatMap(Record.toEntries(exports), ([helper, value]) => {
        return Option.toArray(
          Option.map(flipsAt(value), (count) => {
            return Tuple.make(`${module}.${helper}`, count);
          }),
        );
      });
    }),
    Array.filter(([, count]) => {
      return count >= 2;
    }),
    Array.sort(
      Order.mapInput(Order.String, ([name]: readonly [string, number]) => {
        return name;
      }),
    ),
  );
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

  it.effect('names only functions the installed Effect exports, and each dual returns a function from one argument fewer', () => {
    return Effect.gen(function* () {
      const listed = [...HashMap.keys(DUAL_THRESHOLDS), ...HashMap.keys(FUNCTION_ARGUMENTS), ...HashMap.keys(STRING_ARGUMENTS), ...HashMap.keys(NUMBER_ARGUMENTS), ...FIRST_ARGUMENTS, ...UNARY_STEPS];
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
  });

  it.effect('lists every dual of the pure data modules whose arity the installed Effect counts', () => {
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
  });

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
