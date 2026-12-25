import { assert, describe, it } from '@effect/vitest';
import { Array, Function, Option, Order, pipe, Predicate, Record, Result } from 'effect';

import { EFFECT_CONSTRUCTORS } from '#src/shared/model/effect-constructors.ts';

/**
 * The exports of the installed Effect.
 */
const EFFECT_EXPORTS = await import('effect');

/**
 * The name of an export that is a module holding the global of the module's own name.
 */
const requireGlobalName = ([name, module]: readonly [string, object]): Result.Result<string, void> => {
  const held = Option.all(
    Array.map([module, globalThis], (owner) => {
      return pipe(
        Option.liftPredicate(owner, Predicate.hasProperty(name)),
        Option.map((holder) => {
          return holder[name];
        }),
      );
    }),
  );

  return Result.liftPredicate(
    name,
    () => {
      return Option.exists(held, ([exported, global]) => {
        return exported === global;
      });
    },
    Function.constVoid,
  );
};

describe('The global constructors of Effect', () => {
  it('are every global that a module of the installed Effect exports under its own name', () => {
    const exported = Array.filterMap(Record.toEntries(EFFECT_EXPORTS), requireGlobalName);

    assert.deepStrictEqual(Array.sort(EFFECT_CONSTRUCTORS, Order.String), Array.sort(exported, Order.String));
  });
});
