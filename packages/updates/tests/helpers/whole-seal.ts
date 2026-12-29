import { Effect, Function } from 'effect';

import { AppSeal } from '#src/shared/api/app-seal.ts';
import { SealBroken } from '#src/shared/model/seal-failures.ts';

/**
 * The code hash of every app that {@link WHOLE_SEAL} is asked about.
 */
export const CODE_HASH = '0123456789abcdef0123456789abcdef01234567';

/**
 * A machine that finds the seal of every app whole, as it would for a real one: the stand-ins of a test have none, and
 * only a Mac could check it.
 */
export const WHOLE_SEAL = AppSeal.of({
  check: Function.constant(Effect.void),
  codeHashOf: Function.constant(Effect.succeed(CODE_HASH)),
});

/**
 * A machine that finds the seal of every app broken, as a Mac tells of it.
 */
export const BROKEN_SEAL = AppSeal.of({
  ...WHOLE_SEAL,
  check: () => {
    return Effect.fail(
      SealBroken.make({
        message: 'a sealed resource is missing or invalid',
      }),
    );
  },
});
