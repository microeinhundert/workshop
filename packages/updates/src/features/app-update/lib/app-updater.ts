import { Array, Effect, Function, Option, Predicate, Ref, Stream, SubscriptionRef } from 'effect';

import { findPlaceFault } from '#src/features/app-update/api/app-place.ts';
import { appInspector } from '#src/features/app-update/lib/app-inspector.ts';
import { keepOnly, recallStaged } from '#src/features/app-update/lib/staged-version.ts';
import { type AppProgress, NO_PROGRESS, toldOf } from '#src/features/app-update/model/app-progress.ts';
import type { AppUpdateSettings, RunningApp } from '#src/features/app-update/model/app-update-settings.ts';
import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import type { AppUpdate } from '#src/features/app-update/model/app-update.ts';
import { meetsSystem } from '#src/features/app-update/model/system-order.ts';
import type { StoredProduct } from '#src/features/install/api/installed-versions.ts';
import { keepHistory, readHistory } from '#src/features/install/api/kept-history.ts';
import { clearDownloads } from '#src/features/install/api/library-clearing.ts';
import { versionRecord } from '#src/features/install/api/version-record.ts';
import { listAccepter } from '#src/features/install/lib/accepted-lists.ts';
import { attempted } from '#src/features/install/lib/fetch-attempt.ts';
import { awaitNextLook, LOOK_INTERVAL } from '#src/features/install/lib/look-schedule.ts';
import { awaitRoom } from '#src/features/install/lib/room-wait.ts';
import { updateFollower } from '#src/features/install/lib/update-follower.ts';
import { versionFetcher } from '#src/features/install/lib/version-fetcher.ts';
import { chooseToUpdate } from '#src/features/install/model/choose-version.ts';
import type { InstallFailure } from '#src/features/install/model/install-failures.ts';
import { LibraryFolder } from '#src/features/install/model/library-folder.ts';
import { withDamaged } from '#src/features/install/model/version-history.ts';
import type { MacAppVersion } from '#src/features/version-list/model/mac-app.ts';
import type { VersionSource } from '#src/features/version-list/model/version-source.ts';
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';

/**
 * The file in the folder of a kept Version that says which one it is.
 */
const RECORD_FILE = 'version.json';

/**
 * An app that can be updated: it knows where it is and where newer Versions come from.
 */
interface UpdatableApp {
  readonly bundle: string;
  readonly progress: SubscriptionRef.SubscriptionRef<AppProgress>;
  readonly settings: AppUpdateSettings;
  readonly source: VersionSource;
  readonly stored: StoredProduct<MacAppVersion>;
}

/**
 * Whether a Version is for the machine an app runs on and for the macOS that machine has.
 */
const fitsBeside = ({ platform, system }: RunningApp) => {
  return (version: MacAppVersion) => {
    return version.platform === platform && meetsSystem(system, version.minimumSystem);
  };
};

/**
 * Changes a part of what is known of an update.
 */
const show = ({ progress }: UpdatableApp, change: Partial<AppProgress>) => {
  return SubscriptionRef.update(progress, (known): AppProgress => {
    return {
      ...known,
      ...change,
    };
  });
};

/**
 * Shows that the disk lacks room for a newer Version.
 */
const showLack = (updatable: UpdatableApp, version: VersionNumber, missing: number) => {
  return show(updatable, {
    step: AppUpdateState.cases.WaitingForRoom.make({
      missing,
      version,
    }),
  });
};

/**
 * Waits until the disk has the room that a newer Version lacks, and shows what is still missing as it changes.
 */
const awaitLackingRoom = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { step } = yield* SubscriptionRef.get(updatable.progress);

  if (!AppUpdateState.guards.WaitingForRoom(step)) {
    return;
  }

  yield* awaitRoom(step.missing, (left) => {
    return showLack(updatable, step.version, left);
  });
});

/**
 * Keeps that an archive arrived damaged, so that one that is damaged at its source is not fetched for ever.
 */
const keepDamaged = Effect.fnUntraced(function* ({ sha256 }: Version) {
  const history = yield* readHistory();

  yield* keepHistory(withDamaged(history, sha256));
});

/**
 * Makes what fetches a newer Version and shows it as ready, in the place of one that was before.
 */
const newerFetcher = (updatable: UpdatableApp) => {
  const { settings, source, stored } = updatable;
  const { aroundFetch = Function.identity } = settings;
  const fetchVersion = versionFetcher(stored);

  return Effect.fnUntraced(function* (listed: MacAppVersion) {
    const follower = updateFollower(listed, (step) => {
      return show(updatable, {
        step,
      });
    });

    const fetching = fetchVersion(source, listed, follower).pipe(
      Effect.tapErrorTag('DiskFull', ({ missing }) => {
        return showLack(updatable, listed.version, missing);
      }),
      Effect.tapErrorTag('ArchiveDamaged', () => {
        return keepDamaged(listed);
      }),
    );

    yield* aroundFetch(fetching);
    yield* show(updatable, {
      staged: Option.some(listed),
    });
    yield* keepOnly(Option.some(listed.version));
  });
};

/**
 * The newer Version that is ready, looked for on the disk where none is known, and shown.
 */
const findStaged = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { progress, settings, stored } = updatable;
  const { staged } = yield* SubscriptionRef.get(progress);

  if (Option.isSome(staged)) {
    return staged;
  }

  const recalled = yield* recallStaged(stored, settings.app.version, fitsBeside(settings.app));

  yield* show(updatable, {
    staged: recalled,
  });

  return recalled;
});

/**
 * Makes what asks the source for a Version newer than the one that is ready, or than the app where none is, and fetches
 * it. What an earlier download left is removed where there is none.
 */
const newerLook = (updatable: UpdatableApp) => {
  const { app, product } = updatable.settings;
  const acceptVersions = listAccepter(product);
  const fetchNewer = newerFetcher(updatable);

  return Effect.fnUntraced(function* (acceptedSequence: Ref.Ref<number>, staged: AppProgress['staged']) {
    const versions = yield* acceptVersions(acceptedSequence, updatable.source);
    const history = yield* readHistory();
    const { version: known } = Option.getOrElse(staged, Function.constant(app));

    yield* Option.match(chooseToUpdate(Array.filter(versions, fitsBeside(app)), known, history), {
      onNone: clearDownloads,
      onSome: fetchNewer,
    });
  });
};

/**
 * Makes what looks once: whether the app can be replaced where it is, whether an earlier opening left a newer Version
 * ready, and whether the source has one newer than that.
 */
const updateLook = (updatable: UpdatableApp) => {
  const { bundle, settings } = updatable;
  const lookForNewer = newerLook(updatable);

  return Effect.fnUntraced(function* (acceptedSequence: Ref.Ref<number>) {
    const fault = yield* findPlaceFault(bundle, settings.folder);

    yield* show(updatable, {
      fault,
    });

    if (Option.isSome(fault)) {
      return;
    }

    yield* show(updatable, {
      step: AppUpdateState.cases.Checking.make({}),
    });
    const staged = yield* findStaged(updatable);

    yield* lookForNewer(acceptedSequence, staged);
  });
};

/**
 * Shows that an update rests. A disk without room is told of until there is some.
 */
const showRest = (updatable: UpdatableApp) => {
  return show(updatable, {
    step: AppUpdateState.cases.Idle.make({}),
  });
};

/**
 * Looks for a newer Version of an app for as long as it runs, at once and then at an interval. Nobody waits for one, so
 * the app alone is told of a failure.
 */
const keepLooking = Effect.fnUntraced(function* (updatable: UpdatableApp) {
  const { onFailed } = updatable.settings;
  const acceptedSequence = yield* Ref.make(0);
  const look = updateLook(updatable);
  const awaitAfter = awaitNextLook(awaitLackingRoom(updatable));

  const lookAndWait = look(acceptedSequence).pipe(
    attempted(onFailed, 'update'),
    Effect.matchEffect({
      onFailure: Effect.fnUntraced(function* (failure: InstallFailure) {
        if (!Predicate.isTagged(failure, 'DiskFull')) {
          yield* showRest(updatable);
        }

        yield* awaitAfter(failure);
      }),
      onSuccess: () => {
        return Effect.andThen(showRest(updatable), Effect.sleep(LOOK_INTERVAL));
      },
    }),
  );

  return yield* Effect.forever(lookAndWait);
});

/**
 * An update that never comes.
 */
const NO_UPDATE: AppUpdate = {
  changes: Stream.succeed(AppUpdateState.cases.Off.make({})),
};

/**
 * Begins to keep the app that runs current, for as long as the scope is open: it fetches a newer Version of the app,
 * and leaves it checked and unpacked in a folder beside. Putting it in the place of the app is not its to do.
 *
 * Each look begins with whether the app can be replaced where it is. Where it cannot, nothing is asked for and nothing
 * downloaded, and it is looked at again at the next one. It does nothing for a program that lies in no app of its own
 * or was built without a source. The HTTP client it runs with must not follow redirects by itself, as with
 * `openVersionInstall`.
 */
export const openAppUpdate = Effect.fnUntraced(function* (settings: AppUpdateSettings) {
  const { app, folder, product } = settings;

  const ways = Option.all({
    bundle: app.bundle,
    source: settings.source,
  });

  if (Option.isNone(ways)) {
    return NO_UPDATE;
  }

  const updatable: UpdatableApp = {
    ...ways.value,
    progress: yield* SubscriptionRef.make(NO_PROGRESS),
    settings,
    stored: {
      executableOf: product.executableOf,
      inspect: yield* appInspector(product),
      record: versionRecord(product, RECORD_FILE),
    },
  };

  yield* keepLooking(updatable).pipe(Effect.provideService(LibraryFolder, folder), Effect.forkScoped);

  const update: AppUpdate = {
    changes: SubscriptionRef.changes(updatable.progress).pipe(Stream.map(toldOf), Stream.changes),
  };

  return update;
});
