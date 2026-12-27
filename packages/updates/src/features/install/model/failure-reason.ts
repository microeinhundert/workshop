import { Function, Match, Schema } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { SourceFault } from '#src/features/version-list/model/source-failures.ts';

/**
 * Why an installation failed, in the few words a log may hold: this package's own where it found the fault, and
 * otherwise the kind of the error alone, whose message may name an address or a folder of the person's. It is `none`
 * where the failure says everything itself, and `unknown` where a crash left something of no kind.
 */
export const failureReason = Match.type<InstallFailure>().pipe(
  Match.tag('SourceUnknown', 'VersionMissing', 'DiskFull', Function.constant('none')),
  Match.when(
    {
      cause: Schema.is(SourceFault),
    },
    ({ cause }) => {
      return cause.message;
    },
  ),
  // The errors of the platform, of the HTTP client and of the unpacking keep their kind in a reason of their own.
  Match.when(
    {
      cause: {
        reason: {
          _tag: Match.string,
        },
      },
    },
    ({ cause }) => {
      return cause.reason._tag;
    },
  ),
  Match.when(
    {
      cause: {
        _tag: Match.string,
      },
    },
    ({ cause }) => {
      return cause._tag;
    },
  ),
  Match.when(
    {
      cause: Match.instanceOf(Error),
    },
    ({ cause }) => {
      return cause.name;
    },
  ),
  Match.orElse(Function.constant('unknown')),
);
