import { Effect, Function, Option, Queue, Stream, SubscriptionRef, Tuple } from 'effect';

import { clearUnpacked, findInstalled, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { listReader } from '#src/features/install/api/listed-versions.ts';
import { versionRecord } from '#src/features/install/api/version-record.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { type Installation, showInstalled, takeNewest } from '#src/features/install/lib/installation.ts';
import { type FetchFollower, versionFetcher } from '#src/features/install/lib/version-fetcher.ts';
import { versionUpdater } from '#src/features/install/lib/version-updater.ts';
import { type InstallFailure, SourceUnknown, VersionMissing } from '#src/features/install/model/install-failures.ts';
import type { InstallSettings } from '#src/features/install/model/install-settings.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { pickNewest } from '#src/features/install/model/pick-version.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { emptyLibrary, updateOf, type VersionLibrary } from '#src/features/install/model/version-library.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * Shows how far the fetching of the first Version is.
 */
const installFollower = ({ state }: Installation, { size }: Version): FetchFollower => {
  return {
    onArrived: (received) => {
      return SubscriptionRef.set(
        state,
        InstallState.cases.Downloading.make({
          received,
          size,
        }),
      );
    },
    onUnpacking: SubscriptionRef.set(state, InstallState.cases.Unpacking.make({})),
  };
};

/**
 * Makes what gets the newest Version that fits from the source.
 */
const newestFetcher = <Listed extends Version>(installation: Installation, { isFitting, product, source }: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const listVersions = listReader(product);
  const fetchVersion = versionFetcher(stored);

  return Effect.gen(function* () {
    const known = yield* Effect.fromOption(source, () => {
      return SourceUnknown.make({});
    });

    const versions = yield* Effect.scoped(listVersions(known));

    const version = yield* Effect.fromOption(pickNewest(versions, isFitting), () => {
      return VersionMissing.make({});
    });

    return yield* fetchVersion(known, version, installFollower(installation, version));
  });
};

/**
 * Makes what shows the Version that is installed, and otherwise one fetched from the source, of which nothing is needed
 * where there is one. It says whether it fetched one.
 */
const versionObtainer = <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const { aroundFetch = Function.identity, isFitting } = settings;
  const fetchNewest = newestFetcher(installation, settings, stored);

  return Effect.fn('obtainVersion')(function* () {
    const installed = yield* findInstalled(stored, isFitting);

    if (Option.isSome(installed)) {
      yield* clearUnpacked();
      yield* showInstalled(installation, installed.value);

      return false;
    }

    const fetched = yield* aroundFetch(fetchNewest, 'install');

    yield* showInstalled(installation, fetched);

    return true;
  });
};

/**
 * Shows a failure of an attempt and waits until the next one is asked for.
 */
const awaitRetry = ({ retries, state }: Installation) => {
  return Effect.fnUntraced(function* (failure: InstallFailure) {
    yield* SubscriptionRef.set(
      state,
      InstallState.cases.Failed.make({
        failure,
      }),
    );
    yield* Queue.take(retries);
  });
};

/**
 * Attempts to have a Version until one attempt does, and keeps it current from then on.
 */
const installAndUpdate = Effect.fnUntraced(function* <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>) {
  const { onFailed, product, recordFile } = settings;

  const stored: StoredProduct<Listed> = {
    executableOf: product.executableOf,
    record: versionRecord(product, recordFile),
  };

  const obtainVersion = versionObtainer(installation, settings, stored);
  const keepUpdated = versionUpdater(installation, settings, stored);
  const isListRead = yield* obtainVersion().pipe(attempted(onFailed, 'install'), Effect.tapError(awaitRetry(installation)), Effect.eventually);

  yield* keepUpdated(isListRead);
});

/**
 * Leaves a failure and asks for the next attempt, in one step, so that several calls ask for one attempt.
 */
const retryAfterFailure = Effect.fnUntraced(function* ({ retries, state }: Installation) {
  const hasFailed = yield* SubscriptionRef.modify(state, (current) => {
    if (InstallState.guards.Failed(current)) {
      return Tuple.make(true, InstallState.cases.Checking.make({}));
    }

    return Tuple.make(false, current);
  });

  if (hasFailed) {
    yield* Queue.offer(retries, undefined);
  }
}, Effect.uninterruptible);

/**
 * Begins to get a product onto this machine and to keep it current, for as long as the scope is open.
 *
 * It looks for an installed Version that fits and downloads the newest one where there is none, at once, and again
 * after each failure as soon as that is asked for. Once a Version is installed it looks for a newer one, at once and
 * then at an interval of hours, and installs it beside the one before it. The HTTP client it runs with must not follow
 * redirects by itself, as `NodeHttpClient`'s do not, so that no redirect leaves HTTPS unseen.
 */
export const openVersionInstall = Effect.fnUntraced(function* <Listed extends Version>(settings: InstallSettings<Listed>) {
  const installation: Installation = {
    library: yield* SubscriptionRef.make<VersionLibrary>(emptyLibrary(Option.isSome(settings.source))),
    retries: yield* Queue.unbounded<void>(),
    state: yield* SubscriptionRef.make<InstallState>(InstallState.cases.Checking.make({})),
  };

  yield* installAndUpdate(installation, settings).pipe(Effect.provideService(LibraryFolder, settings.folder), Effect.forkScoped);

  const install: VersionInstall = {
    changes: SubscriptionRef.changes(installation.state),
    retry: retryAfterFailure(installation),
    takeNewest: takeNewest(installation),
    updates: SubscriptionRef.changes(installation.library).pipe(Stream.map(updateOf), Stream.changes),
  };

  return install;
});
