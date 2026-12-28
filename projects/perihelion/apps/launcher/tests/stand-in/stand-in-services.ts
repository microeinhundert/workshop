import { AppUpdateState, InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Array, ByteSize, Config, Duration, Effect, FileSystem, Function, Layer, Option, pipe, Schedule, Schema, Stream, Struct, SubscriptionRef } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherNotReplaced } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';
import { StageControl, type Transport } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { SHOW_SECONDS } from '#src/pages/launcher-page/show-time.ts';
import { starterOf } from '#tests/helpers/playback/program-starter.ts';
import { moveRefusalOf } from '#tests/helpers/stuck-launchers.ts';

/**
 * How long the stand-in stays in each state it passes through by itself.
 */
const STEP = Duration.millis(400);

/**
 * How often a playing Show tells where it is, as the Stage's control does.
 */
const TELLING = Duration.millis(250);

/**
 * The version the stand-in installs.
 */
const VERSION = VersionNumber.make('1.4.0');

/**
 * The size of the stand-in's download, in bytes, as large as a packaged Stage.
 */
const SIZE = ByteSize.toNumberUnsafe(ByteSize.gibibytes(2));

/**
 * The parts of the download that have arrived at each step.
 */
const ARRIVED = [0, 0.25, 0.5, 0.75, 1];

/**
 * What the stand-in is held in, as JSON: what the page shows but for the Launcher itself and the reports, which are its
 * own here too.
 */
export const HeldState = Schema.fromJsonString(LauncherSnapshot.mapFields(Struct.omit(['launcher', 'reports'])));

/**
 * What the stand-in begins in where it is not held.
 */
const BEGINNING: typeof HeldState.Type = {
  hasMoved: false,
  install: InstallState.cases.Checking.make({}),
  launcherUpdate: AppUpdateState.cases.Off.make({}),
  run: StageRun.cases.Stopped.make({}),
  update: UpdateState.cases.Idle.make({}),
};

/**
 * The one state the stand-in begins in and stays in, for a picture of it; none where it plays its part from the start.
 */
const heldSnapshot = Config.option(Config.schema(HeldState, 'STAND_IN_STATE'));

/**
 * The states an installation passes through, each for a step.
 */
const INSTALLATION: readonly InstallState[] = [
  InstallState.cases.Checking.make({}),
  ...Array.map(ARRIVED, (part) => {
    return InstallState.cases.Downloading.make({
      received: SIZE * part,
      size: SIZE,
    });
  }),
  InstallState.cases.Unpacking.make({}),
  InstallState.cases.Installed.make({
    version: VERSION,
  }),
];

/**
 * Waits until the file a test names is there, so the download is still running when the test looks, however slow the
 * machine is. Without a name it waits for nothing.
 */
const downloadMayGoOn = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* Config.option(Config.String('STAND_IN_FINISH_FILE'));

  if (Option.isSome(file)) {
    yield* Effect.repeat(fileSystem.exists(file.value), {
      schedule: Schedule.spaced(Duration.millis(50)),
      until: Boolean,
    });
  }
}).pipe(Effect.orDie);

/**
 * Passes through the states of an installation, whose download goes on once it may.
 */
const installIn = (state: SubscriptionRef.SubscriptionRef<InstallState>) => {
  return Effect.forEach(
    INSTALLATION,
    Effect.fnUntraced(function* (next) {
      yield* SubscriptionRef.set(state, next);
      yield* Effect.sleep(STEP);

      if (InstallState.guards.Downloading(next)) {
        yield* downloadMayGoOn;
      }
    }),
    {
      concurrency: 1,
      discard: true,
    },
  );
};

/**
 * Makes an installation that downloads nothing, and passes through its states by itself unless one is held.
 */
const standInInstall = Effect.gen(function* () {
  const held = yield* heldSnapshot;
  const { install, update } = Option.getOrElse(held, Function.constant(BEGINNING));
  const state = yield* SubscriptionRef.make<InstallState>(install);
  const fileSystem = yield* FileSystem.FileSystem;
  const installation = installIn(state).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));

  if (Option.isNone(held)) {
    yield* Effect.forkScoped(installation);
  }

  return StageInstall.of({
    changes: SubscriptionRef.changes(state),
    retry: installation,
    // Held in one state, it has nothing to start, so a start is refused too.
    starter: pipe(
      Option.liftPredicate(held, Option.isNone),
      Option.as(
        starterOf({
          executable: '/stand-in/Perihelion',
          version: VERSION,
        }),
      ),
      Effect.succeed,
    ),
    updates: Stream.succeed(update),
  });
});

/**
 * What refuses to go anywhere, as a Stage held in one state does.
 */
const goNowhere = () => {
  return Effect.failSync(() => {
    return StageCommandRefused.make({});
  });
};

/**
 * What goes to a moment of the Show, which only plays once the warning is answered. It takes a step to, as a busy Stage
 * does, and tells where the Show is meanwhile.
 */
const goTo = (run: SubscriptionRef.SubscriptionRef<StageRun>) => {
  return ({ isPlaying, seconds }: Transport) => {
    const gone = SubscriptionRef.set(
      run,
      StageRun.cases.Running.make({
        isFlashWarningGiven: true,
        isPlaying,
        seconds,
      }),
    );

    return Effect.delay(gone, STEP);
  };
};

/**
 * Plays the Show on by one telling, where it plays.
 */
const playedOn = (run: StageRun): Option.Option<StageRun> => {
  if (!StageRun.guards.Running(run) || !run.isPlaying) {
    return Option.none();
  }

  return Option.some(
    StageRun.cases.Running.make({
      isFlashWarningGiven: true,
      isPlaying: true,
      seconds: (run.seconds + Duration.toSeconds(TELLING)) % SHOW_SECONDS,
    }),
  );
};

/**
 * Starts the Stage in a step, up to its warning.
 */
const startIn = Effect.fnUntraced(function* (run: SubscriptionRef.SubscriptionRef<StageRun>) {
  yield* SubscriptionRef.set(run, StageRun.cases.Starting.make({}));
  yield* Effect.sleep(STEP);
  yield* SubscriptionRef.set(
    run,
    StageRun.cases.Running.make({
      isFlashWarningGiven: false,
      isPlaying: false,
      seconds: 0,
    }),
  );
});

/**
 * Makes a Stage that is not there: it starts after a step, warns, and holds what it is told, unless it is held itself.
 */
const standInStage = Effect.gen(function* () {
  const held = yield* heldSnapshot;
  const begun = Option.getOrElse(held, Function.constant(BEGINNING));
  const run = yield* SubscriptionRef.make<StageRun>(begun.run);

  const setTransport: StageControl['Service']['setTransport'] = Option.isSome(held) ? goNowhere : goTo(run);

  if (Option.isNone(held)) {
    yield* SubscriptionRef.updateSome(run, playedOn).pipe(Effect.repeat(Schedule.spaced(TELLING)), Effect.forkScoped);
  }

  const beginning = setTransport({
    isPlaying: true,
    seconds: 0,
  });

  return StageControl.of({
    answerFlashWarning: Function.constant(beginning),
    changes: SubscriptionRef.changes(run),
    setTransport,
    start: Effect.andThen(startIn(run)),
    stop: SubscriptionRef.set(run, StageRun.cases.Stopped.make({})),
  });
});

/**
 * Makes an update of the Launcher that stays as far as it is, and restarts for a newer one or moves as the Launcher
 * does, unless a test wants to see that refused.
 */
const standInUpdate = Effect.gen(function* () {
  const held = yield* heldSnapshot;
  const { hasMoved, launcherUpdate } = Option.getOrElse(held, Function.constant(BEGINNING));
  const isRefusing = yield* Config.withDefault(Config.Boolean('STAND_IN_REFUSES_TO_QUIT'), false);
  const launcherQuit = yield* LauncherQuit;

  return LauncherUpdate.of({
    changes: Stream.succeed(launcherUpdate),
    hasMoved,
    move: isRefusing ? moveRefusalOf(launcherUpdate) : launcherQuit,
    pageAnswered: Effect.void,
    restart: isRefusing ? LauncherNotReplaced.make({}) : launcherQuit,
  });
});

/**
 * The stand-ins the test build of the Launcher runs with.
 */
export const standInServices = Layer.orDie(Layer.mergeAll(Layer.effect(StageInstall, standInInstall), Layer.effect(StageControl, standInStage), Layer.effect(LauncherUpdate, standInUpdate)));
