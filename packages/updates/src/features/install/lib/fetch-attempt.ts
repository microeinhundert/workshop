import { crashReporterFor } from '@microeinhundert/effect-kit';
import { Cause, Effect, Function, Schema } from 'effect';

import { InstallFailure, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import type { FetchPurpose, InstallSettings } from '#src/features/install/model/install-settings.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Reports a crash of an attempt, but for the failure it may have come after.
 */
const reportCrash = crashReporterFor(Schema.is(InstallFailure));

/**
 * Turns a crash into a library that cannot be used, so that whoever waits for the attempt is not left waiting for one
 * that has ended.
 */
const crashed = (cause: unknown) => {
  return LibraryUnusable.make({
    cause,
  });
};

/**
 * What the app is told of an attempt's failure through.
 */
type OnFailed = InstallSettings<Version>['onFailed'];

/**
 * Tells the app of a failure. A crash of the app's own hearing is reported and holds nothing up.
 */
const tellApp = (onFailed: OnFailed, failure: InstallFailure, purpose: FetchPurpose) => {
  return Effect.suspend(() => {
    return onFailed(failure, purpose);
  }).pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash), Effect.catchDefect(Function.constant(Effect.void)));
};

/**
 * Runs an attempt to have a Version so that it ends with one or with a failure the app was told of: a crash of it is
 * reported and is a failure too.
 */
export const attempted = (onFailed: OnFailed, purpose: FetchPurpose) => {
  return <Success, Requirements>(attempt: Effect.Effect<Success, InstallFailure, Requirements>) => {
    return attempt.pipe(
      Effect.tapCauseIf(Cause.hasDies, reportCrash),
      Effect.catchDefect(crashed),
      Effect.tapError((failure) => {
        return tellApp(onFailed, failure, purpose);
      }),
    );
  };
};
