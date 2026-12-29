import { Effect, Function } from 'effect';

import { type AppFacts, AppManifest } from '#src/shared/api/app-manifest.ts';

/**
 * A machine on which every app says this of itself: the stand-ins of a test say nothing, and only a Mac could read it.
 */
export const statedManifest = (facts: AppFacts) => {
  return AppManifest.of({
    read: Function.constant(Effect.succeed(facts)),
  });
};
