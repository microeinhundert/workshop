import { Duration, Effect, Function, Match, Option, Schedule, Struct, SubscriptionRef } from 'effect';

import { clearDownloads, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { listReader } from '#src/features/install/api/listed-versions.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { type Installation, showReady } from '#src/features/install/lib/installation.ts';
import { type FetchFollower, versionFetcher } from '#src/features/install/lib/version-fetcher.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { InstallSettings } from '#src/features/install/model/install-settings.ts';
import { isNewer, pickNewest } from '#src/features/install/model/pick-version.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * How long an app stays open between two looks for a newer Version: a person who leaves it open for a day still gets
 * one the same day, and the source is asked for one small file a few times.
 */
const LOOK_INTERVAL = Duration.hours(4);

/**
 * How long it waits to look again where the source could not be reached. The network is often back within minutes, and
 * a download that broke off then goes on where it stopped.
 */
const UNREACHABLE_PAUSE = Duration.minutes(15);

/**
 * How long to wait after a look that failed. What is wrong with a list, an archive or the disk does not mend itself
 * within minutes, and an archive that was thrown away is fetched whole again.
 */
const pauseAfter = Match.type<InstallFailure>().pipe(
  Match.tag('SourceUnreachable', Function.constant(UNREACHABLE_PAUSE)),
  Match.tag('ArchiveDamaged', 'DiskFull', 'LibraryUnusable', 'SourceUnknown', 'VersionListUntrusted', 'VersionMissing', Function.constant(LOOK_INTERVAL)),
  Match.exhaustive,
);

/**
 * Looks again as long after a look as that one says.
 */
const UNTIL_NEXT_LOOK = Schedule.identity<Duration.Duration>().pipe(
  Schedule.addDelay(({ output }) => {
    return Effect.succeed(output);
  }),
);

/**
 * Shows what an update does now, none where it rests.
 */
const showStep = ({ library }: Installation, step: Option.Option<UpdateState>) => {
  return SubscriptionRef.update(
    library,
    Struct.assign({
      step,
    }),
  );
};

/**
 * Shows how far the fetching of a newer Version is.
 */
const updateFollower = (installation: Installation, { size, version }: Version): FetchFollower => {
  return {
    onArrived: (received) => {
      const downloading = UpdateState.cases.Downloading.make({
        received,
        size,
        version,
      });

      return showStep(installation, Option.some(downloading));
    },
    onUnpacking: showStep(
      installation,
      Option.some(
        UpdateState.cases.Unpacking.make({
          version,
        }),
      ),
    ),
  };
};

/**
 * Makes what asks a source for a Version that fits and is newer than the installed one, and installs the newest of them
 * beside it. It gives none where there is none; nothing goes on with a download then. Asking is no fetching to the app:
 * it goes on for as long as the app is open, and mostly comes back with nothing.
 */
const updateFetcher = <Listed extends Version>(installation: Installation, { aroundFetch = Function.identity, isFitting, product }: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const listVersions = listReader(product);
  const fetchVersion = versionFetcher(stored);

  return Effect.fnUntraced(function* (source: VersionSource) {
    const { installed } = yield* SubscriptionRef.get(installation.library);
    const versions = yield* Effect.scoped(listVersions(source));

    const newer = pickNewest(versions, (listed) => {
      return (
        isFitting(listed) &&
        Option.exists(installed, ({ version }) => {
          return isNewer(listed.version, version);
        })
      );
    });

    if (Option.isNone(newer)) {
      yield* clearDownloads();

      return Option.none<InstalledVersion>();
    }

    const fetched = yield* aroundFetch(fetchVersion(source, newer.value, updateFollower(installation, newer.value)), 'update');

    return Option.some(fetched);
  });
};

/**
 * Makes what looks once for a newer Version and shows it as ready where one is installed. It gives how long to wait
 * before the next look. Nobody waits for it, so the app alone is told of a failure, and the installed Version stays.
 */
const updateLook = <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const { onFailed } = settings;
  const fetchNewer = updateFetcher(installation, settings, stored);
  const rest = showStep(installation, Option.none());

  return Effect.fnUntraced(
    function* (source: VersionSource) {
      yield* showStep(installation, Option.some(UpdateState.cases.Checking.make({})));
      const newer = yield* fetchNewer(source);

      yield* Option.match(newer, {
        onNone: Function.constant(rest),
        onSome: (version) => {
          return showReady(installation, version);
        },
      });

      return LOOK_INTERVAL;
    },
    attempted(onFailed, 'update'),
    Effect.catch((error) => {
      return Effect.as(rest, pauseAfter(error));
    }),
  );
};

/**
 * Makes what looks for a newer Version for as long as it runs, at once and then at an interval, or first after that
 * interval where the list has just been read. It ends at once where the app has no source.
 */
export const versionUpdater = <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const look = updateLook(installation, settings, stored);

  return Effect.fnUntraced(function* (isListRead: boolean) {
    if (Option.isNone(settings.source)) {
      return;
    }

    if (isListRead) {
      yield* Effect.sleep(LOOK_INTERVAL);
    }

    yield* Effect.repeat(look(settings.source.value), UNTIL_NEXT_LOOK);
  });
};
