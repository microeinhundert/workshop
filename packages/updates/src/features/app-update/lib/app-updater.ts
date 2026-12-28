import { Array, Context, Effect, FileSystem, Function, Option, Path, Predicate, Ref, Stream, SubscriptionRef, SynchronizedRef } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

import { askedHandOver, letGo, makeReady } from '#src/features/app-update/lib/app-leaving.ts';
import { askedMove } from '#src/features/app-update/lib/app-moving.ts';
import { beginTrial } from '#src/features/app-update/lib/app-trial.ts';
import { recallStaged } from '#src/features/app-update/lib/staged-version.ts';
import { storedApp } from '#src/features/app-update/lib/stored-app.ts';
import { isStillListed } from '#src/features/app-update/lib/taken-back.ts';
import { canReplace, show, type UpdatableApp } from '#src/features/app-update/lib/updatable-app.ts';
import { type AppProgress, progressFrom, toldOf } from '#src/features/app-update/model/app-progress.ts';
import type { AppUpdateSettings } from '#src/features/app-update/model/app-update-settings.ts';
import { AppUpdateState } from '#src/features/app-update/model/app-update-state.ts';
import type { AppUpdate } from '#src/features/app-update/model/app-update.ts';
import { fitsBeside } from '#src/features/app-update/model/fitting-app.ts';
import { HandOverMeans } from '#src/features/app-update/model/hand-over-means.ts';
import { hasMovedHere } from '#src/features/app-update/model/moved-word.ts';
import { keepHistory, readHistory } from '#src/features/install/api/kept-history.ts';
import { clearDownloads } from '#src/features/install/api/library-clearing.ts';
import { listAccepter } from '#src/features/install/lib/accepted-lists.ts';
import { tellApp } from '#src/features/install/lib/crash-guard.ts';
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
import type { Version, VersionNumber } from '#src/features/version-list/model/version.ts';
import { AppSeal } from '#src/shared/api/app-seal.ts';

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
    yield* makeReady(updatable, listed);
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

  const recalled = yield* recallStaged(stored, settings.app);

  yield* show(updatable, {
    staged: recalled,
  });

  return recalled;
});

/**
 * The Version that is ready once the list was read. One that was taken back is let go, unless it is to take the place
 * of the app: it stays the one that is ready then, so that no other archive of its number is unpacked over it.
 */
const stillReady = Effect.fnUntraced(function* (updatable: UpdatableApp, staged: AppProgress['staged'], listed: readonly MacAppVersion[]) {
  if (Option.isNone(staged) || isStillListed(staged.value, listed)) {
    return staged;
  }

  const isGone = yield* letGo(updatable, staged.value);

  return Option.filter(staged, Function.constant(!isGone));
});

/**
 * Makes what asks the source for a Version newer than the one that is ready, or than the app where none is, and fetches
 * it. One that is ready and was taken back is let go first. What an earlier download left is removed where there is
 * nothing to fetch.
 */
const newerLook = (updatable: UpdatableApp) => {
  const { app, product } = updatable.settings;
  const acceptVersions = listAccepter(product);
  const fetchNewer = newerFetcher(updatable);

  return Effect.fnUntraced(function* (acceptedSequence: Ref.Ref<number>, staged: AppProgress['staged']) {
    const versions = yield* acceptVersions(acceptedSequence, updatable.source);
    const ready = yield* stillReady(updatable, staged, versions);
    const history = yield* readHistory();
    const { version: known } = Option.getOrElse(ready, Function.constant(app));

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
  const lookForNewer = newerLook(updatable);

  return Effect.fnUntraced(function* (acceptedSequence: Ref.Ref<number>) {
    const isReplaceable = yield* canReplace(updatable);

    if (!isReplaceable) {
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
 * The services a change or a move is made with, for an app that asks for one without any.
 */
const handOverServices = Effect.map(Effect.context<AppSeal | ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path>(), Context.pick(AppSeal, ChildProcessSpawner.ChildProcessSpawner, FileSystem.FileSystem, HandOverMeans, Path.Path));

/**
 * Tells the app why its start could not look after the update, where that is so: no log was open then.
 */
const tellOfStart = ({ onFailed, opening }: AppUpdateSettings) => {
  return Option.match(opening.failure, {
    onNone: Function.constant(Effect.void),
    onSome: (failure) => {
      return tellApp(() => {
        return onFailed(failure);
      });
    },
  });
};

/**
 * What an app gets that cannot be updated: no newer Version ever comes.
 */
const withoutUpdate = (confirm: AppUpdate['confirm'], hasMoved: boolean): AppUpdate => {
  return {
    changes: Stream.succeed(AppUpdateState.cases.Off.make({})),
    confirm,
    handOver: Effect.succeed(false),
    hasMoved,
    move: Effect.succeed('failed'),
  };
};

/**
 * What an app gets that can be updated.
 */
const withUpdate = (updatable: UpdatableApp, confirm: AppUpdate['confirm'], services: Effect.Success<typeof handOverServices>): AppUpdate => {
  return {
    changes: SubscriptionRef.changes(updatable.progress).pipe(Stream.map(toldOf), Stream.changes),
    confirm,
    handOver: Effect.provideContext(askedHandOver(updatable), services),
    hasMoved: hasMovedHere(updatable.settings.args),
    move: Effect.provideContext(askedMove(updatable), services),
  };
};

/**
 * Begins to look for newer Versions of an app that can be updated, once its trial is over.
 */
const beginLooking = Effect.fnUntraced(function* (updatable: UpdatableApp, awaitConfirmed: Effect.Effect<void>) {
  yield* awaitConfirmed.pipe(Effect.andThen(keepLooking(updatable)), Effect.provideService(LibraryFolder, updatable.settings.folder), Effect.forkScoped);
});

/**
 * Begins to keep the app that runs current, for as long as the scope is open: it fetches a newer Version of the app,
 * and leaves it checked and unpacked in a folder beside. That one takes the place of the app at the next start
 * (`startApp`, which every app that is opened here has run before) or once it is asked to.
 *
 * Each look begins with whether the app can be replaced where it is. Where it cannot, nothing is asked for and nothing
 * downloaded, and it is looked at again at the next one. A newer app that has yet to confirm looks for nothing until it
 * has, and neither does one whose start failed, which may have to. It does nothing for a program that lies in no app of
 * its own or was built without a source. The HTTP client it runs with must not follow redirects by itself, as with
 * `openVersionInstall`.
 */
export const openAppUpdate = Effect.fnUntraced(function* (settings: AppUpdateSettings) {
  const { app, args, folder, opening, product, source } = settings;
  const services = yield* handOverServices;
  const trial = yield* beginTrial(settings);
  const confirm = trial.confirm.pipe(Effect.provideService(LibraryFolder, folder), Effect.provideContext(services));

  yield* tellOfStart(settings);

  if (Option.isNone(app.bundle) || Option.isNone(source)) {
    return withoutUpdate(confirm, hasMovedHere(args));
  }

  const updatable: UpdatableApp = {
    bundle: app.bundle.value,
    isLeaving: yield* SynchronizedRef.make(false),
    progress: yield* SubscriptionRef.make(progressFrom(opening.setAside)),
    settings,
    source: source.value,
    stored: yield* storedApp(product),
  };

  yield* beginLooking(updatable, trial.awaitConfirmed);

  return withUpdate(updatable, confirm, services);
});
