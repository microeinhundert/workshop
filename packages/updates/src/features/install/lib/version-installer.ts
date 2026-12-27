import { crashReporterFor } from '@microeinhundert/effect-kit';
import { Cause, Effect, Function, MutableRef, Option, type Predicate, Queue, Ref, Schema, SubscriptionRef, Tuple } from 'effect';

import { type OnArrived, prepareArchive, receiveArchive, verifyArchive } from '#src/features/install/api/arriving-archive.ts';
import { clearDownloads, findInstalled, installArchive, makeWay, type StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { archiveFrom, listReader } from '#src/features/install/api/listed-versions.ts';
import { versionRecord } from '#src/features/install/api/version-record.ts';
import { InstallFailure, LibraryUnusable, SourceUnknown, VersionMissing } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { pickNewest } from '#src/features/install/model/pick-version.ts';
import type { InstalledVersion, VersionInstall } from '#src/features/install/model/version-install.ts';
import type { Product } from '#src/features/version-list/model/product.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version } from '#src/features/version-list/model/version.ts';

/**
 * How many steps a whole download is reported in at most, beside its beginning: enough for a bar that moves smoothly,
 * and few whatever the size of the network's pieces.
 */
const REPORTED_STEPS = 1000;

/**
 * What an installation is told by the app that owns it.
 */
interface InstallSettings<Listed extends Version> {
  /**
   * Runs the fetching of a Version, from the asking for the list to the unpacked Version, as a trace of the app's own
   * does. It is run as it is where the app has none.
   */
  readonly aroundFetch?: <Success, Failure, Requirements>(fetch: Effect.Effect<Success, Failure, Requirements>) => Effect.Effect<Success, Failure, Requirements>;
  /**
   * The folder the product's Versions are kept in, which is this installation's alone.
   */
  readonly folder: string;
  /**
   * Whether the app can use a Version on this machine: what it needs of the platform and of the product's own fields.
   */
  readonly isFitting: Predicate.Predicate<Listed>;
  /**
   * Hears of each failure before the state shows it, for the app's log: a state carries no cause out of the process.
   */
  readonly onFailed: (failure: InstallFailure) => Effect.Effect<void>;
  readonly product: Product<Listed>;
  /**
   * The name of the file that says which Version an installed one is. A Version whose record has another name is not
   * found, so an app keeps the name it began with.
   */
  readonly recordFile: string;
  /**
   * Where Versions are downloaded from, none where the app was built without a source.
   */
  readonly source: Option.Option<VersionSource>;
}

/**
 * Tells everyone who follows the installation how far it is.
 */
type Announce = (state: InstallState) => Effect.Effect<void>;

/**
 * Reports a download each time it has grown by a step, and at its end.
 */
const stepwise = ({ size }: Version, arrived: number, announce: Announce): OnArrived => {
  const step = size / REPORTED_STEPS;
  const reported = MutableRef.make(arrived);

  return (received) => {
    if (received < size && received - MutableRef.get(reported) < step) {
      return Effect.void;
    }

    MutableRef.set(reported, received);

    return announce(
      InstallState.cases.Downloading.make({
        received,
        size,
      }),
    );
  };
};

/**
 * Downloads what is not here yet of a Version's archive.
 */
const download = Effect.fnUntraced(function* (source: VersionSource, version: Version, announce: Announce) {
  const arrived = yield* prepareArchive(version);

  if (arrived === version.size) {
    return;
  }

  const rest = yield* archiveFrom(source, version, arrived);

  yield* announce(
    InstallState.cases.Downloading.make({
      received: rest.start,
      size: version.size,
    }),
  );
  yield* receiveArchive(version, rest, stepwise(version, rest.start, announce));
}, Effect.scoped);

/**
 * Makes what gets the newest Version that fits from the source.
 */
const versionFetcher = <Listed extends Version>({ isFitting, product, source }: InstallSettings<Listed>, stored: StoredProduct<Listed>) => {
  const listVersions = listReader(product);

  return Effect.fnUntraced(function* (announce: Announce) {
    const known = yield* Effect.fromOption(source, () => {
      return SourceUnknown.make({});
    });

    const versions = yield* Effect.scoped(listVersions(known));

    const version = yield* Effect.fromOption(pickNewest(versions, isFitting), () => {
      return VersionMissing.make({});
    });

    yield* makeWay(version);
    yield* download(known, version, announce);
    yield* announce(InstallState.cases.Unpacking.make({}));
    yield* verifyArchive(version);

    return yield* installArchive(stored, version);
  });
};

/**
 * Makes what gives the Version that is installed, and otherwise one fetched from the source, of which nothing is needed
 * where there is one.
 */
const versionObtainer = <Listed extends Version>(settings: InstallSettings<Listed>) => {
  const { aroundFetch = Function.identity, isFitting, product, recordFile } = settings;

  const stored: StoredProduct<Listed> = {
    executableOf: product.executableOf,
    record: versionRecord(product, recordFile),
  };

  const fetchVersion = versionFetcher(settings, stored);

  return Effect.fn('obtainVersion')(function* (announce: Announce) {
    const installed = yield* findInstalled(stored, isFitting);

    if (Option.isSome(installed)) {
      yield* clearDownloads();

      return installed.value;
    }

    const fetched = yield* aroundFetch(fetchVersion(announce));

    yield* clearDownloads();

    return fetched;
  });
};

/**
 * Reports a crash of an attempt, but for the failure it may have come after.
 */
const reportCrash = crashReporterFor(Schema.is(InstallFailure));

/**
 * Shows a crash as a library that cannot be used, so that whoever waits for the product is not left waiting for an
 * attempt that has ended.
 */
const crashed = (cause: unknown) => {
  return LibraryUnusable.make({
    cause,
  });
};

/**
 * What the attempts to install and those who follow them share.
 */
interface Installation {
  readonly installed: Ref.Ref<Option.Option<InstalledVersion>>;
  /**
   * The attempts that were asked for and have not begun.
   */
  readonly retries: Queue.Queue<void>;
  readonly state: SubscriptionRef.SubscriptionRef<InstallState>;
}

/**
 * Tells the app of a failure. A crash of the app's own hearing is reported and holds nothing up.
 */
const tellApp = (onFailed: InstallSettings<Version>['onFailed'], failure: InstallFailure) => {
  return Effect.suspend(() => {
    return onFailed(failure);
  }).pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash), Effect.catchDefect(Function.constant(Effect.void)));
};

/**
 * Tells the app of a failure and shows it, and waits until the next attempt is asked for.
 */
const awaitRetry = ({ retries, state }: Installation, onFailed: InstallSettings<Version>['onFailed']) => {
  return Effect.fnUntraced(function* (failure: InstallFailure) {
    yield* tellApp(onFailed, failure);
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
 * Attempts to install a Version until one attempt does.
 */
const attemptUntilInstalled = Effect.fnUntraced(function* <Listed extends Version>(installation: Installation, settings: InstallSettings<Listed>) {
  const { installed, state } = installation;
  const obtainVersion = versionObtainer(settings);

  const version = yield* obtainVersion((next) => {
    return SubscriptionRef.set(state, next);
  }).pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash), Effect.catchDefect(crashed), Effect.tapError(awaitRetry(installation, settings.onFailed)), Effect.eventually);

  yield* Ref.set(installed, Option.some(version));
  yield* SubscriptionRef.set(
    state,
    InstallState.cases.Installed.make({
      version: version.version,
    }),
  );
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
 * Begins to get a product onto this machine, for as long as the scope is open: it looks for an installed Version that
 * fits and downloads the newest one where there is none, at once, and again after each failure as soon as that is asked
 * for. The HTTP client it runs with must not follow redirects by itself, as `NodeHttpClient`'s do not, so that no
 * redirect leaves HTTPS unseen.
 */
export const openVersionInstall = Effect.fnUntraced(function* <Listed extends Version>(settings: InstallSettings<Listed>) {
  const installation: Installation = {
    installed: yield* Ref.make(Option.none<InstalledVersion>()),
    retries: yield* Queue.unbounded<void>(),
    state: yield* SubscriptionRef.make<InstallState>(InstallState.cases.Checking.make({})),
  };

  yield* attemptUntilInstalled(installation, settings).pipe(Effect.provideService(LibraryFolder, settings.folder), Effect.forkScoped);

  const install: VersionInstall = {
    changes: SubscriptionRef.changes(installation.state),
    installed: Ref.get(installation.installed),
    retry: retryAfterFailure(installation),
  };

  return install;
});
