import { assert, describe, it } from '@effect/vitest';
import { assertExitFailure } from '@effect/vitest/utils';
import { Cause, Effect } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';

import { mutate } from '@/shared/ui/atom-mutation';

/**
 * A mutation that doubles its input.
 */
const double = Atom.fn((value: number) => {
  return Effect.succeed(value * 2);
});

/**
 * A mutation that fails with its input.
 */
const reject = Atom.fn((reason: string) => {
  return Effect.fail(reason);
});

/**
 * Runs a program with a fresh atom registry.
 */
const withRegistry = <Success, Failure>(program: Effect.Effect<Success, Failure, AtomRegistry.AtomRegistry>) => {
  return Effect.suspend(() => {
    return program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, AtomRegistry.make()));
  });
};

describe('Atom mutation', () => {
  it.effect('succeeds with the result of the mutation', () => {
    return Effect.gen(function* () {
      const result = yield* withRegistry(mutate(double, 21));

      assert.strictEqual(result, 42);
    });
  });

  it.effect('fails with the failure of the mutation', () => {
    return Effect.gen(function* () {
      const exit = yield* Effect.exit(withRegistry(mutate(reject, 'refused')));

      assertExitFailure(exit, Cause.fail('refused'));
    });
  });
});
