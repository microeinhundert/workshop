import { Effect, Function } from 'effect';

import { AppSeal } from '#src/shared/api/app-seal.ts';

/**
 * A machine that finds the seal of every app whole, as it would for a real one: the stand-ins of a test have none, and
 * only a Mac could check it.
 */
export const WHOLE_SEAL = AppSeal.of({
  check: Function.constant(Effect.void),
});
