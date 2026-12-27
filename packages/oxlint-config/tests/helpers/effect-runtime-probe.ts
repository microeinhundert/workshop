import { Array, Effect, Function, Option, Order, pipe, Predicate, Record, String, Tuple } from 'effect';

import { splitName } from '#src/features/helper-tables/lib/effect-installed-helpers.ts';
import { HELPER_PACKAGES } from '#src/shared/lib/effect/effect-packages.ts';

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
type Exports = {
  readonly [Key in string]: Callable | undefined;
};

/**
 * The exports of the modules of the installed Effect, by module.
 */
export type RuntimeModules = {
  readonly [Key in string]: Exports;
};

/**
 * A helper with the number the table or the runtime gives it.
 */
export type Numbered = readonly (readonly [string, number])[];

/**
 * What a module of the tables imports from at runtime: `effect/Array`, `effect/http/HttpClient`, or for a module of
 * another package (`@effect/ui/Command`, `@effect/ui/html.Html`) its own path.
 */
const importSpecifier = (module: string): string => {
  const isOwned = Array.some(HELPER_PACKAGES, ({ prefix }) => {
    return String.isNonEmpty(prefix) && pipe(module, String.startsWith(prefix));
  });

  return pipe(isOwned ? module : `effect/${module}`, String.replaceAll('.', '/'));
};

/**
 * The exports of every module that the names belong to, imported at runtime.
 */
export const runtimeModules = (names: readonly string[]): Effect.Effect<RuntimeModules> => {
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
export const returnsFunction = (helper: Callable | undefined, count: number): Option.Option<boolean> => {
  const attempt = Option.liftThrowable((callable: Callable) => {
    return Predicate.isFunction(callable(...Array.replicate(SENTINEL, count)));
  });

  return Option.flatMap(Option.fromNullishOr(helper), attempt);
};

/**
 * The most sentinels a configured helper may take as its configuration. Every member of the table takes one today
 * (`Effect.provideService(key)` returns its dual from the key alone); two leaves room for a configuration of two
 * arguments.
 */
const MAX_CONFIGURATION = 2;

/**
 * Whether a helper that takes its configuration first returns a dual at runtime: called with its configuration (one or
 * two sentinels) it returns a function, and that function called with one argument fewer than its data-first form, the
 * sentinel, returns a function again.
 */
export const returnsConfiguredDual = (helper: Callable | undefined): boolean => {
  /**
   * The probe of one helper with a number of sentinels as its configuration, none when it throws.
   */
  const attempt = (count: number) => {
    return Option.liftThrowable((callable: Callable) => {
      const configured = callable(...Array.replicate(SENTINEL, count));

      return Predicate.isFunction(configured) && Predicate.isFunction(configured(SENTINEL));
    });
  };

  const callable = Option.fromNullishOr(helper);

  return pipe(
    Array.range(1, MAX_CONFIGURATION),
    Array.some((count) => {
      return Option.exists(Option.flatMap(callable, attempt(count)), Function.identity);
    }),
  );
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
export const runtimeExport = (runtime: RuntimeModules, name: string): Callable | undefined => {
  const [module, helper] = splitName(name);

  return pipe(runtime, Record.get(module), Option.flatMap(Record.get(helper)), Option.getOrUndefined);
};

/**
 * The helpers of the pure data modules that the installed Effect runs as a data-first form from some number of
 * arguments on, with that number, sorted by name.
 */
export const countedDuals = (runtime: RuntimeModules): Numbered => {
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
    Array.sortWith(([name]: readonly [string, number]) => {
      return name;
    }, Order.String),
  );
};
