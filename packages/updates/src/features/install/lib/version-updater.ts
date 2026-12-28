import { Array, Duration, Effect, Function, Match, Option, Predicate, SubscriptionRef } from 'effect';

import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { clearDownloads } from '#src/features/install/api/library-clearing.ts';
import { listAccepter } from '#src/features/install/lib/accepted-lists.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { changeLibrary, type Installation, showLack, showReady, showRest, showStep } from '#src/features/install/lib/installation.ts';
import { awaitRoom } from '#src/features/install/lib/room-wait.ts';
import { type FetchFollower, versionFetcher } from '#src/features/install/lib/version-fetcher.ts';
import { chooseToUpdate } from '#src/features/install/model/choose-version.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import type { InstallSettings } from '#src/features/install/model/install-settings.ts';
import { UpdateState } from '#src/features/install/model/update-state.ts';
import type { InstalledVersion } from '#src/features/install/model/version-install.ts';
import { nextOf, withDamagedArchive } from '#src/features/install/model/version-library.ts';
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
 * Waits until it is time for the next look after one that failed. What is wrong with a list, an archive or the folder
 * does not mend itself within minutes. A disk without room is asked for it meanwhile, so that a person who frees some
 * does not wait for hours.
 */
const awaitNextLook = (installation: Installation) => {
  return Match.type<InstallFailure>().pipe(
    Match.tag('DiskFull', () => {
      return awaitRoom(installation).pipe(Effect.catchTag('PlatformError', Function.constant(Effect.never)), Effect.timeoutOption(LOOK_INTERVAL), Effect.asVoid);
    }),
    Match.tag('SourceUnreachable', Function.constant(Effect.sleep(UNREACHABLE_PAUSE))),
    Match.tag('ArchiveDamaged', 'LibraryUnusable', 'SourceUnknown', 'VersionListUntrusted', 'VersionMissing', Function.constant(Effect.sleep(LOOK_INTERVAL))),
    Match.exhaustive,
  );
};

/**
 * Shows that a look failed: the update rests, and only a disk without room is told of.
 */
const showFailed = (installation: Installation, failure: InstallFailure) => {
  if (Predicate.isTagged(failure, 'DiskFull')) {
    return showStep(installation, Option.none());
  }

  return showRest(installation);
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
 * Makes what fetches a newer Version, and keeps what a failure says beyond this look: that the disk lacks room for it,
 * or that its archive was damaged.
 */
const newerFetcher = <Listed extends Version>(installation: Installation, stored: StoredProduct<Listed>) => {
  const fetchVersion = versionFetcher(stored);

  return (source: VersionSource, listed: Listed) => {
    return fetchVersion(source, listed, updateFollower(installation, listed)).pipe(
      Effect.tapErrorTag('DiskFull', ({ missing }) => {
        return showLack(installation, listed.version, missing);
      }),
      Effect.tapErrorTag('ArchiveDamaged', () => {
        return changeLibrary(installation, (library) => {
          return withDamagedArchive(library, listed.sha256);
        });
      }),
    );
  };
};

/**
 * Makes what asks a source for a Version that fits and is newer than the one in use, and installs the newest of them
 * beside it. It gives none where there is none; nothing goes on with a download then. Asking is no fetching to the app:
 * it goes on for as long as the app is open, and mostly comes back with nothing.
 */
const updateFetcher = <Listed extends Version>(installation: Installation, { aroundFetch = Function.identity, isFitting, product }: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const acceptVersions = listAccepter(product);
  const fetchNewer = newerFetcher(installation, stored);

  return Effect.fnUntraced(function* (source: VersionSource) {
    const versions = yield* acceptVersions(installation.acceptedSequence, source);
    const library = yield* SubscriptionRef.get(installation.library);

    const newer = Option.flatMap(nextOf(library), ({ version }) => {
      return chooseToUpdate(Array.filter(versions, isFitting), version, library.history);
    });

    if (Option.isNone(newer)) {
      yield* clearDownloads();

      return Option.none<InstalledVersion>();
    }

    const fetched = yield* aroundFetch(fetchNewer(source, newer.value), 'update');

    return Option.some(fetched);
  });
};

/**
 * Makes what looks once for a newer Version, shows it as ready where one is installed, and waits until it is time for
 * the next look. Nobody waits for an update, so the app alone is told of a failure, and the installed Version stays.
 */
const updateLook = <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const { onFailed } = settings;
  const fetchNewer = updateFetcher(installation, settings, stored);
  const awaitAfter = awaitNextLook(installation);

  return Effect.fnUntraced(
    function* (source: VersionSource) {
      yield* showStep(installation, Option.some(UpdateState.cases.Checking.make({})));
      const newer = yield* fetchNewer(source);

      yield* Option.match(newer, {
        onNone: () => {
          return showRest(installation);
        },
        onSome: (version) => {
          return showReady(installation, version);
        },
      });
    },
    attempted(onFailed, 'update'),
    Effect.matchEffect({
      onFailure: (error) => {
        return Effect.andThen(showFailed(installation, error), awaitAfter(error));
      },
      onSuccess: Function.constant(Effect.sleep(LOOK_INTERVAL)),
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

    return yield* Effect.forever(look(settings.source.value));
  });
};
