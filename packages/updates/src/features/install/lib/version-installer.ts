import { Array, Context, Effect, FileSystem, Function, Option, Path, Queue, Ref, Stream, Struct, SubscriptionRef, Tuple } from 'effect';

import { findInstalled, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { keepHistory, readHistory } from '#src/features/install/api/kept-history.ts';
import { clearInterrupted } from '#src/features/install/api/library-clearing.ts';
import { versionRecord } from '#src/features/install/api/version-record.ts';
import { listAccepter } from '#src/features/install/lib/accepted-lists.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { type Installation, showInstalled } from '#src/features/install/lib/installation.ts';
import { type FetchFollower, versionFetcher } from '#src/features/install/lib/version-fetcher.ts';
import { removeOutdated } from '#src/features/install/lib/version-remover.ts';
import { starterOf } from '#src/features/install/lib/version-starter.ts';
import { versionUpdater } from '#src/features/install/lib/version-updater.ts';
import { chooseToInstall } from '#src/features/install/model/choose-version.ts';
import { type InstallFailure, SourceUnknown, VersionMissing } from '#src/features/install/model/install-failures.ts';
import type { InstallSettings } from '#src/features/install/model/install-settings.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import type { VersionInstall } from '#src/features/install/model/version-install.ts';
import { emptyLibrary, updateOf, type VersionLibrary } from '#src/features/install/model/version-library.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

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
  const acceptVersions = listAccepter(product);
  const fetchVersion = versionFetcher(stored);

  return Effect.gen(function* () {
    const known = yield* Effect.fromOption(source, () => {
      return SourceUnknown.make({});
    });

    const versions = yield* acceptVersions(installation.acceptedSequence, known);

    const { history } = yield* SubscriptionRef.get(installation.library);

    const version = yield* Effect.fromOption(chooseToInstall(Array.filter(versions, isFitting), history), () => {
      return VersionMissing.make({});
    });

    return yield* fetchVersion(known, version, installFollower(installation, version));
  });
};

/**
 * Takes what is known of the Versions from the disk.
 */
const recall = Effect.fnUntraced(function* ({ library }: Installation) {
  const history = yield* readHistory();

  yield* SubscriptionRef.update(
    library,
    Struct.assign({
      history,
    }),
  );
});

/**
 * Makes what shows the Versions that are installed, and otherwise one fetched from the source, of which nothing is
 * needed where there is one. It says whether it fetched one.
 */
const versionObtainer = <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const { aroundFetch = Function.identity, isFitting } = settings;
  const fetchNewest = newestFetcher(installation, settings, stored);

  return Effect.fn('obtainVersion')(function* () {
    yield* recall(installation);
    yield* clearInterrupted();
    const installed = yield* findInstalled(stored, isFitting);

    if (Array.isReadonlyArrayNonEmpty(installed)) {
      yield* showInstalled(installation, installed);

      return false;
    }

    const fetched = yield* aroundFetch(fetchNewest, 'install');

    yield* showInstalled(installation, [fetched]);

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
 * A product as its Versions are installed here.
 */
const storedProduct = <Listed extends Version>({ product, recordFile }: InstallSettings<Listed>): StoredProduct<Listed> => {
  return {
    executableOf: product.executableOf,
    inspect: Function.constant(Effect.void),
    record: versionRecord(product, recordFile),
  };
};

/**
 * Attempts to have a Version until one attempt does, and keeps it current from then on.
 */
const installAndUpdate = Effect.fnUntraced(function* <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>, stored: StoredProduct<Listed>) {
  const { onFailed } = settings;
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
 * An installation that knows of nothing yet. A start keeps what it says of its
 * Version from whichever program it runs in, so what that needs is taken here.
 */
const makeInstallation = Effect.fnUntraced(function* <Listed extends Version>({ folder, onRefused, source }: InstallSettings<Listed>) {
  const files = yield* Effect.map(Effect.context<FileSystem.FileSystem | Path.Path>(), Context.pick(FileSystem.FileSystem, Path.Path));

  const installation: Installation = {
    acceptedSequence: yield* Ref.make(0),
    keep: (history) => {
      return keepHistory(history).pipe(Effect.provideService(LibraryFolder, folder), Effect.provideContext(files));
    },
    library: yield* SubscriptionRef.make<VersionLibrary>(emptyLibrary(Option.isSome(source))),
    onRefused,
    retries: yield* Queue.unbounded<void>(),
    state: yield* SubscriptionRef.make<InstallState>(InstallState.cases.Checking.make({})),
    worked: yield* Queue.unbounded<VersionNumber>(),
  };

  return installation;
});

/**
 * Begins to get a product onto this machine and to keep it current, for as long as the scope is open.
 *
 * It looks for an installed Version that fits and downloads the newest one where there is none, at
 * once, and again after each failure as soon as that is asked for. Once a Version is installed it
 * looks for a newer one, at once and then at an interval of hours, and installs it beside the one
 * before it. Once a newer one works, it removes the older ones. The HTTP client it runs with must not
 * follow redirects by itself, as `NodeHttpClient`'s do not, so that no redirect leaves HTTPS unseen.
 */
export const openVersionInstall = Effect.fnUntraced(function* <Listed extends Version>(settings: InstallSettings<Listed>) {
  const installation = yield* makeInstallation(settings);
  const stored = storedProduct(settings);

  yield* Effect.all([installAndUpdate(installation, settings, stored), removeOutdated(installation, stored)], {
    concurrency: 'unbounded',
    discard: true,
  }).pipe(Effect.provideService(LibraryFolder, settings.folder), Effect.forkScoped);

  const install: VersionInstall = {
    changes: SubscriptionRef.changes(installation.state),
    retry: retryAfterFailure(installation),
    starter: starterOf(installation),
    updates: SubscriptionRef.changes(installation.library).pipe(Stream.map(updateOf), Stream.changes),
  };

  return install;
});
