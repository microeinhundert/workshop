import { crashReporterFor } from '@microeinhundert/effect-kit';
import { Cause, Effect, Function, Schema } from 'effect';

import { InstallFailure } from '#src/features/install/model/install-failures.ts';

/**
 * Reports a crash of what an installation runs, but for the failure it may have come after.
 */
export const reportCrash = crashReporterFor(Schema.is(InstallFailure));

/**
 * Runs what an installation can go on without: a crash of it is reported and ends nothing else.
 */
export const dispensable = <Requirements>(effect: Effect.Effect<void, never, Requirements>) => {
  return effect.pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash), Effect.catchDefect(Function.constant(Effect.void)));
};

/**
 * Tells the app something it asked to hear. A crash of the app's own hearing is reported and holds nothing up.
 */
export const tellApp = (telling: () => Effect.Effect<void>) => {
  return dispensable(Effect.suspend(telling));
};
