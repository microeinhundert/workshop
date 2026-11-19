import { describe, it } from '@effect/vitest';
import { Effect, Exit } from 'effect';
import { Atom, AtomRegistry } from 'effect/reactivity';
import { expect } from 'vite-plus/test';

import { mutate } from '@/shared/ui/atom-mutation';

/**
 * Runs a program with a fresh atom registry.
 */
const withRegistry = <Success, Failure>(program: Effect.Effect<Success, Failure, AtomRegistry.AtomRegistry>) => {
  return Effect.suspend(() => {
    return program.pipe(Effect.provideService(AtomRegistry.AtomRegistry, AtomRegistry.make()));
  });
};

describe('Mutation programs', () => {
  it.effect('succeeds with the result of the mutation', () => {
    return Effect.gen(function* () {
      const double = Atom.fn((value: number) => {
        return Effect.succeed(value * 2);
      });

      const result = yield* withRegistry(mutate(double, 21));
      expect(result).toBe(42);
    });
  });

  it.effect('fails with the failure of the mutation', () => {
    return Effect.gen(function* () {
      const reject = Atom.fn((reason: string) => {
        return Effect.fail(reason);
      });

      const exit = yield* Effect.exit(withRegistry(mutate(reject, 'refused')));
      expect(exit).toStrictEqual(Exit.fail('refused'));
    });
  });
});
