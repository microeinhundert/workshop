import { STAGE_API_VERSION } from '@microeinhundert/perihelion-remote-control';
import { Cause, Effect, Layer, MutableRef, Option, Queue, Ref, Schema, SubscriptionRef, Tuple } from 'effect';

import { type OnArrived, prepareArchive, receiveArchive, verifyArchive } from '#src/features/install/api/arriving-archive.ts';
import { clearDownloads, findInstalled, installArchive, makeWay } from '#src/features/install/api/installed-stages.ts';
import { archiveFrom, listReleases } from '#src/features/install/api/stage-releases.ts';
import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { failureReason } from '#src/features/install/model/failure-reason.ts';
import { InstallFailure, LibraryUnusable, ReleaseMissing, SourceUnknown } from '#src/features/install/model/install-failures.ts';
import { InstallState } from '#src/features/install/model/install-state.ts';
import { pickNewest, type StageNeeds } from '#src/features/install/model/pick-release.ts';
import { type InstalledStage, StageInstall } from '#src/features/install/model/stage-install.ts';
import type { StageRelease } from '#src/features/install/model/stage-release.ts';
import { LauncherStageSource, type StageSource } from '#src/features/install/model/stage-source.ts';
import { traced } from '#src/shared/lib/launcher-trace.ts';
import { crashReporterFor } from '#src/shared/lib/report-crash.ts';

/**
 * How many steps a whole download is reported in at most, beside its beginning: enough for a bar that moves smoothly,
 * and few whatever the size of the network's pieces.
 */
const REPORTED_STEPS = 1000;

/**
 * What this Launcher needs of a Stage.
 */
const NEEDS: StageNeeds = {
  apiVersion: STAGE_API_VERSION,
  platform: THIS_PLATFORM,
};

/**
 * Tells everyone who follows the installation how far it is.
 */
type Announce = (state: InstallState) => Effect.Effect<void>;

/**
 * Reports a download each time it has grown by a step, and at its end.
 */
const stepwise = ({ size }: StageRelease, arrived: number, announce: Announce): OnArrived => {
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
 * Downloads what is not here yet of a release's archive.
 */
const download = Effect.fnUntraced(function* (source: StageSource, release: StageRelease, announce: Announce) {
  const arrived = yield* prepareArchive(release);

  if (arrived === release.size) {
    return;
  }

  const rest = yield* archiveFrom(source, release, arrived);

  yield* announce(
    InstallState.cases.Downloading.make({
      received: rest.start,
      size: release.size,
    }),
  );
  yield* receiveArchive(release, rest, stepwise(release, rest.start, announce));
}, Effect.scoped);

/**
 * The newest release that fits this Launcher, of those its source lists.
 */
const chooseRelease = Effect.fnUntraced(function* (source: StageSource) {
  const releases = yield* listReleases(source);

  return yield* Effect.fromOption(pickNewest(releases, NEEDS), () => {
    return ReleaseMissing.make({});
  });
}, Effect.scoped);

/**
 * Gets the newest Stage that fits this Launcher from its source.
 */
const fetchStage = Effect.fnUntraced(function* (announce: Announce) {
  const launcherStageSource = yield* LauncherStageSource;

  const source = yield* Effect.fromOption(launcherStageSource, () => {
    return SourceUnknown.make({});
  });

  const release = yield* chooseRelease(source);

  yield* makeWay(release);
  yield* download(source, release, announce);
  yield* announce(InstallState.cases.Unpacking.make({}));
  yield* verifyArchive(release);

  return yield* installArchive(release);
}, traced('stage.install'));

/**
 * The Stage that is installed, and otherwise one fetched from the source, of which nothing is needed where there is
 * one.
 */
const obtainStage = Effect.fn('obtainStage')(function* (announce: Announce) {
  const installed = yield* findInstalled(NEEDS);

  if (Option.isSome(installed)) {
    yield* clearDownloads();

    return installed.value;
  }

  const fetched = yield* fetchStage(announce);

  yield* clearDownloads();

  return fetched;
});

/**
 * Reports a crash of an attempt, but for the failure it may have come after.
 */
const reportCrash = crashReporterFor(Schema.is(InstallFailure));

/**
 * Shows a crash as a library that cannot be used, so that whoever waits for the Stage is not left waiting for an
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
  readonly installed: Ref.Ref<Option.Option<InstalledStage>>;
  /**
   * The attempts that were asked for and have not begun.
   */
  readonly retries: Queue.Queue<void>;
  readonly state: SubscriptionRef.SubscriptionRef<InstallState>;
}

/**
 * Shows a failure, and waits until the next attempt is asked for. Its reason goes to the log, since the state carries
 * no cause out of this process.
 */
const awaitRetry = ({ retries, state }: Installation) => {
  return Effect.fnUntraced(function* (failure: InstallFailure) {
    yield* Effect.logWarning('stage_install_failed').pipe(
      Effect.annotateLogs({
        failure: failure._tag,
        reason: failureReason(failure),
      }),
    );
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
 * Attempts to install the Stage until one attempt does.
 */
const attemptUntilInstalled = Effect.fnUntraced(function* (installation: Installation) {
  const { installed, state } = installation;

  const stage = yield* obtainStage((next) => {
    return SubscriptionRef.set(state, next);
  }).pipe(Effect.tapCauseIf(Cause.hasDies, reportCrash), Effect.catchDefect(crashed), Effect.tapError(awaitRetry(installation)), Effect.eventually);

  yield* Ref.set(installed, Option.some(stage));
  yield* SubscriptionRef.set(
    state,
    InstallState.cases.Installed.make({
      version: stage.version,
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
 * Begins to get the Stage onto this machine, for as long as the scope is open: an attempt at once, and another after
 * each failure as soon as it is asked for.
 */
const openInstall = Effect.gen(function* () {
  const installation: Installation = {
    installed: yield* Ref.make(Option.none<InstalledStage>()),
    retries: yield* Queue.unbounded<void>(),
    state: yield* SubscriptionRef.make<InstallState>(InstallState.cases.Checking.make({})),
  };

  yield* Effect.forkScoped(attemptUntilInstalled(installation));

  return StageInstall.of({
    changes: SubscriptionRef.changes(installation.state),
    installed: Ref.get(installation.installed),
    retry: retryAfterFailure(installation),
  });
});

/**
 * Gets the Stage onto this machine, over the network and the disk. Its HTTP client must not follow redirects by
 * itself, as `NodeHttpClient`'s do not, so that no redirect leaves HTTPS unseen.
 */
export const stageInstallLayerNoDeps = Layer.effect(StageInstall, openInstall);
