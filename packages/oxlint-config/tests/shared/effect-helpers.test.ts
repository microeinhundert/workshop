import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, FileSystem, HashMap, HashSet, Option, Order, Path, pipe, Record, Tuple } from 'effect';
import { Url } from 'effect/http';

import { DUAL_ARITIES, HELPER_MODULES, UNARY_STEPS } from '#src/shared/effect-helpers.ts';
import { type Classification, helpersOf, LISTED_BY_HAND } from '#src/shared/effect-signatures.ts';

/**
 * The helpers of every module in the table, read from the installed sources of Effect.
 */
const installedHelpers = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const url = yield* Effect.fromResult(Url.fromString(import.meta.resolve('effect/package.json')));
  const manifest = yield* path.fromFileUrl(url);

  const perModule = yield* Effect.forEach(
    Array.fromIterable(HELPER_MODULES),
    (module) => {
      return Effect.map(fileSystem.readFileString(path.join(path.dirname(manifest), 'src', `${module}.ts`)), (text) => {
        return helpersOf(module, text);
      });
    },
    {
      concurrency: 'unbounded',
    },
  );

  return Record.fromEntries(Array.flatMap(perModule, Record.toEntries));
});

/**
 * The names of the helpers a classification selects, sorted.
 */
const namesWhere = (helpers: Record.ReadonlyRecord<string, Classification>, keep: (helper: Classification) => boolean): readonly string[] => {
  return pipe(Record.keys(Record.filter(helpers, keep)), Array.sort(Order.String));
};

layer(NodeServices.layer)('effect-helpers', (it) => {
  it.effect('lists every dual helper of the installed Effect with the arguments of its data-first form', () => {
    return Effect.gen(function* () {
      const helpers = yield* installedHelpers;

      const installed = Array.map(
        namesWhere(helpers, (helper) => {
          return Option.isSome(helper.arity);
        }),
        (name) => {
          return Tuple.make(
            name,
            Option.getOrElse(helpers[name]?.arity ?? Option.none(), () => {
              return 0;
            }),
          );
        },
      );

      const listed = Array.sort(
        HashMap.toEntries(DUAL_ARITIES),
        Order.mapInput(Order.String, ([name]: readonly [string, number]) => {
          return name;
        }),
      );

      assert.deepStrictEqual(listed, installed);
    });
  });

  it.effect('lists every unary helper of the installed Effect that is a pipe step', () => {
    return Effect.gen(function* () {
      const helpers = yield* installedHelpers;

      const installed = Array.sort(
        [
          ...namesWhere(helpers, (helper) => {
            return helper.unary;
          }),
          ...LISTED_BY_HAND,
        ],
        Order.String,
      );

      assert.deepStrictEqual(Array.sort(Array.fromIterable(UNARY_STEPS), Order.String), installed);
    });
  });

  it.effect('reads the arguments of the data-first form of the helpers the house rules name', () => {
    return Effect.gen(function* () {
      const helpers = yield* installedHelpers;

      const arities = Array.map(['Option.getOrElse', 'Array.sort', 'String.split', 'Option.flatMapNullishOr', 'Array.reduce', 'Effect.forEach'], (name) => {
        return helpers[name]?.arity;
      });

      assert.deepStrictEqual(arities, [Option.some(2), Option.some(2), Option.some(2), Option.some(2), Option.some(3), Option.none()]);
    });
  });

  it('lists the helpers that convert or read their data as steps, and not the constructors that wrap a value', () => {
    assert.isTrue(
      Array.every(['String.trimEnd', 'Array.fromIterable', 'Option.getOrThrow'], (name) => {
        return HashSet.has(UNARY_STEPS, name);
      }),
    );
    assert.isFalse(
      Array.some(['Effect.succeed', 'Option.some', 'Result.succeed'], (name) => {
        return HashSet.has(UNARY_STEPS, name);
      }),
    );
  });
});
