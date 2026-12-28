import { Array, ByteSize, Config, Duration, Effect, FileSystem, Function, Layer, Option, pipe, Predicate, Schedule, Schema, Struct, SubscriptionRef } from 'effect';

import { InstallState } from '#src/features/install/model/install-state.ts';
import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { StageVersion } from '#src/features/install/model/stage-release.ts';
import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';
import { StageControl, type TransportMove } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { SHOW_SECONDS } from '#src/pages/launcher-page/show-time.ts';
import { openingAfter, skippedRun, startedRun } from '#tests/stand-in/stand-in-opening.ts';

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
const VERSION = StageVersion.make('1.4.0');

/**
 * The size of the stand-in's download, in bytes, as large as a packaged Stage.
 */
const SIZE = ByteSize.toNumberUnsafe(ByteSize.gibibytes(2));

/**
 * The parts of the download that have arrived at each step.
 */
const ARRIVED = [0, 0.25, 0.5, 0.75, 1];

/**
 * What the stand-in is held in, as JSON: what the page shows but for the reports, which are the Launcher's own here
 * too.
 */
export const HeldState = Schema.fromJsonString(LauncherSnapshot.mapFields(Struct.omit(['reports'])));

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

  const state = yield* SubscriptionRef.make<InstallState>(
    Option.match(held, {
      onNone: () => {
        return InstallState.cases.Checking.make({});
      },
      onSome: Struct.get('install'),
    }),
  );

  const fileSystem = yield* FileSystem.FileSystem;
  const installation = installIn(state).pipe(Effect.provideService(FileSystem.FileSystem, fileSystem));

  if (Option.isNone(held)) {
    yield* Effect.forkScoped(installation);
  }

  return StageInstall.of({
    changes: SubscriptionRef.changes(state),
    // Held in one state, it has nothing to start, so a start is refused too.
    installed: pipe(
      Option.liftPredicate(held, Option.isNone),
      Option.as({
        executable: '/stand-in/Perihelion',
        version: VERSION,
      }),
      Effect.succeed,
    ),
    retry: installation,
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
 * What plays the Show, which only plays once the warning is answered, or holds it, and goes to a moment first where one
 * is named. It takes a step to, as a busy Stage does, and tells where the Show is meanwhile.
 */
const goTo = (run: SubscriptionRef.SubscriptionRef<StageRun>) => {
  return ({ isPlaying, seconds }: TransportMove) => {
    const gone = SubscriptionRef.updateSome(run, (current) => {
      if (!StageRun.guards.Running(current)) {
        return Option.none();
      }

      const goingOn = {
        ...current,
        isFlashWarningGiven: true,
        isPlaying,
      };

      if (Predicate.isUndefined(seconds)) {
        return Option.some(goingOn);
      }

      return Option.some({
        ...goingOn,
        openingSecondsLeft: Option.none(),
        seconds,
      });
    });

    return Effect.delay(gone, STEP);
  };
};

/**
 * Plays the Show on by one telling, where it plays, or the Opening before it.
 */
const playedOn = (run: StageRun): Option.Option<StageRun> => {
  if (!StageRun.guards.Running(run) || !run.isPlaying) {
    return Option.none();
  }

  const step = Duration.toSeconds(TELLING);

  if (Option.isSome(run.openingSecondsLeft)) {
    return Option.some({
      ...run,
      openingSecondsLeft: openingAfter(run.openingSecondsLeft, step),
    });
  }

  return Option.some({
    ...run,
    seconds: (run.seconds + step) % SHOW_SECONDS,
  });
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

  const run = yield* SubscriptionRef.make<StageRun>(
    Option.match(held, {
      onNone: () => {
        return StageRun.cases.Stopped.make({});
      },
      onSome: Struct.get('run'),
    }),
  );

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
    skipOpening: SubscriptionRef.updateSome(run, skippedRun),
    start: Function.constant(startIn(run)),
    startShow: (start) => {
      return SubscriptionRef.set(run, startedRun(start));
    },
    stop: SubscriptionRef.set(run, StageRun.cases.Stopped.make({})),
  });
});

/**
 * The stand-ins the test build of the Launcher runs with.
 */
export const standInServices = Layer.orDie(Layer.merge(Layer.effect(StageInstall, standInInstall), Layer.effect(StageControl, standInStage)));
