import { Duration, Effect, Function, Match, type PlatformError } from 'effect';

import type { InstallFailure } from '#src/features/install/model/install-failures.ts';

/**
 * How long an app stays open between two looks for a newer Version: a person who leaves it open for a day still gets
 * one the same day, and the source is asked for one small file a few times.
 */
export const LOOK_INTERVAL = Duration.hours(4);

/**
 * How long it waits to look again where the source could not be reached. The network is often back within minutes, and
 * a download that broke off then goes on where it stopped.
 */
const UNREACHABLE_PAUSE = Duration.minutes(15);

/**
 * Makes what waits until it is time for the next look after one that failed. What is wrong with a list, an archive or
 * the folder does not mend itself within minutes. A disk without room is asked for it meanwhile, by the given wait, so
 * that a person who frees some does not wait for hours.
 */
export const awaitNextLook = <Requirements>(awaitRoom: Effect.Effect<void, PlatformError.PlatformError, Requirements>) => {
  return Match.type<InstallFailure>().pipe(
    Match.tag('DiskFull', () => {
      return awaitRoom.pipe(Effect.catchTag('PlatformError', Function.constant(Effect.never)), Effect.timeoutOption(LOOK_INTERVAL), Effect.asVoid);
    }),
    Match.tag('SourceUnreachable', Function.constant(Effect.sleep(UNREACHABLE_PAUSE))),
    Match.tag('ArchiveDamaged', 'LibraryUnusable', 'SourceUnknown', 'VersionListUntrusted', 'VersionMissing', Function.constant(Effect.sleep(LOOK_INTERVAL))),
    Match.exhaustive,
  );
};
