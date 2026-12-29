import { Cause, Effect } from 'effect';

import { reportCrash, tellApp } from '#src/features/install/lib/crash-guard.ts';
import { type InstallFailure, LibraryUnusable } from '#src/features/install/model/install-failures.ts';
import type { FetchPurpose, InstallSettings } from '#src/features/install/model/install-settings.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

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
 * Runs an attempt to have a Version so that it ends with one or with a failure the app was told of: a crash of it is
 * reported and is a failure too.
 */
export const attempted = (onFailed: OnFailed, purpose: FetchPurpose) => {
  return <Success, Requirements>(attempt: Effect.Effect<Success, InstallFailure, Requirements>) => {
    return attempt.pipe(
      Effect.tapCauseIf(Cause.hasDies, reportCrash),
      Effect.catchDefect(crashed),
      Effect.tapError((failure) => {
        return tellApp(() => {
          return onFailed(failure, purpose);
        });
      }),
    );
  };
};
