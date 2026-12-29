import type { ShowStart } from '@microeinhundert/perihelion-remote-control';
import { AppUpdateState, InstallState, UpdateState, VersionNumber } from '@microeinhundert/updates';
import { Array, ByteSize, Config, Duration, Effect, FileSystem, Function, Layer, Option, pipe, Predicate, Schedule, Schema, Stream, Struct, SubscriptionRef } from 'effect';

import { StageInstall } from '#src/features/install/model/stage-install.ts';
import { LauncherQuit } from '#src/features/launcher-update/model/launcher-quit.ts';
import { LauncherNotReplaced } from '#src/features/launcher-update/model/launcher-update-failures.ts';
import { LauncherUpdate } from '#src/features/launcher-update/model/launcher-update.ts';
import { keptOpeningSettingLayer } from '#src/features/opening/api/kept-opening-setting.ts';
import { StageCommandRefused, StageCommandUnanswered } from '#src/features/playback/model/playback-failures.ts';
import { StageControl, type TransportMove } from '#src/features/playback/model/stage-control.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { LauncherSnapshot } from '#src/pages/launcher-page/launcher-snapshot.ts';
import { SHOW_SECONDS } from '#src/pages/launcher-page/show-time.ts';
import { starterOf } from '#tests/helpers/playback/program-starter.ts';
import { moveRefusalOf } from '#tests/helpers/stuck-launchers.ts';
import { answeredRun, openingAfter, skippedRun, standInAnnouncementsLayer, startedRun, unkeptSettingLayer } from '#tests/stand-in/stand-in-opening.ts';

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
  isOpeningPlayed: true,
  launcherUpdate: AppUpdateState.cases.Off.make({}),
  run: StageRun.cases.Stopped.make({}),
  update: UpdateState.cases.Idle.make({}),
  voice: 'ready',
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
 * Waits until the file a test names in the variable is there, so that what comes after it has not happened yet when the
 * test looks, however slow the machine is. Without a name it waits for nothing.
 */
const fileNamedBy = Effect.fnUntraced(function* (variable: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const file = yield* Config.option(Config.String(variable));

  if (Option.isSome(file)) {
    yield* Effect.repeat(fileSystem.exists(file.value), {
      schedule: Schedule.spaced(Duration.millis(50)),
      until: Boolean,
    });
  }
}, Effect.orDie);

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
        yield* fileNamedBy('STAND_IN_FINISH_FILE');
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
 * What a Stage takes while it runs.
 */
type StageCommands = Pick<StageControl['Service'], 'answerFlashWarning' | 'setTransport' | 'skipOpening' | 'startShow'>;

/**
 * What refuses to go anywhere, as a Stage held in one state does.
 */
const goNowhere = () => {
  return Effect.failSync(() => {
    return StageCommandRefused.make({});
  });
};

/**
 * What plays the Show or holds it, and goes to a moment first where one is named. It takes a step to, as a busy Stage
 * does, and tells where the Show is meanwhile.
 */
const goTo = (run: SubscriptionRef.SubscriptionRef<StageRun>) => {
  return ({ isPlaying, seconds }: TransportMove) => {
    const gone = SubscriptionRef.updateSome(run, (current) => {
      if (!StageRun.guards.Running(current)) {
        return Option.none();
      }

      const goingOn = {
        ...current,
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
 * Plays the Show on by one telling, or the Opening before it: where it plays, which it does only once its warning is
 * answered.
 */
const playedOn = (run: StageRun): Option.Option<StageRun> => {
  if (!StageRun.guards.Running(run)) {
    return Option.none();
  }

  if (!run.isFlashWarningGiven || !run.isPlaying) {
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
 * Starts the Stage in a step, up to its warning. As on the Stage, the Show plays by itself once that is answered,
 * unless it is held first.
 */
const startIn = Effect.fnUntraced(function* (run: SubscriptionRef.SubscriptionRef<StageRun>) {
  yield* SubscriptionRef.set(run, StageRun.cases.Starting.make({}));
  yield* Effect.sleep(STEP);
  yield* SubscriptionRef.set(
    run,
    StageRun.cases.Running.make({
      isFlashWarningGiven: false,
      isPlaying: true,
      seconds: 0,
    }),
  );
});

/**
 * What starts the Show. As the Stage does, it answers at once and tells of the Show a little later. Its answer is lost
 * where a test asks for that.
 */
const startsShow = Effect.fnUntraced(function* (run: SubscriptionRef.SubscriptionRef<StageRun>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const scope = yield* Effect.scope;
  const isAnswerLost = yield* Config.withDefault(Config.Boolean('STAND_IN_LOSES_ANSWER'), false);

  const answer = Effect.when(
    Effect.failSync(() => {
      return StageCommandUnanswered.make({});
    }),
    Effect.succeed(isAnswerLost),
  );

  return (start: ShowStart) => {
    return fileNamedBy('STAND_IN_SHOW_FILE').pipe(Effect.andThen(SubscriptionRef.set(run, startedRun(start))), Effect.provideService(FileSystem.FileSystem, fileSystem), Effect.forkIn(scope), Effect.andThen(answer), Effect.asVoid);
  };
});

/**
 * What takes the commands to a Stage that is not held.
 */
const obeying = (run: SubscriptionRef.SubscriptionRef<StageRun>, startShow: StageCommands['startShow']): StageCommands => {
  return {
    answerFlashWarning: () => {
      return SubscriptionRef.updateSome(run, answeredRun);
    },
    setTransport: goTo(run),
    skipOpening: SubscriptionRef.updateSome(run, skippedRun),
    startShow,
  };
};

/**
 * What takes the commands to a Stage that is held in one state: it refuses them all, and does not answer the one that
 * skips the Opening, so that the page has both to say.
 */
const REFUSING: StageCommands = {
  answerFlashWarning: goNowhere,
  setTransport: goNowhere,
  skipOpening: Effect.failSync(() => {
    return StageCommandUnanswered.make({});
  }),
  startShow: goNowhere,
};

/**
 * Makes a Stage that is not there: it starts after a step, warns, and holds what it is told, unless it is held itself.
 */
const standInStage = Effect.gen(function* () {
  const held = yield* heldSnapshot;
  const begun = Option.getOrElse(held, Function.constant(BEGINNING));
  const run = yield* SubscriptionRef.make<StageRun>(begun.run);

  if (Option.isNone(held)) {
    yield* SubscriptionRef.updateSome(run, playedOn).pipe(Effect.repeat(Schedule.spaced(TELLING)), Effect.forkScoped);
  }

  const startShow = yield* startsShow(run);

  return StageControl.of({
    ...(Option.isSome(held) ? REFUSING : obeying(run, startShow)),
    changes: SubscriptionRef.changes(run),
    start: Effect.andThen(startIn(run)),
    stop: SubscriptionRef.set(run, StageRun.cases.Stopped.make({})),
  });
});

/**
 * The announcements nobody hears, and the setting of the Opening: the Launcher's own, which keeps it in the folder of
 * the run, or one that cannot keep it where the stand-in is held.
 */
const standInOpeningLayer = Layer.unwrap(
  Effect.map(
    heldSnapshot,
    Option.match({
      onNone: () => {
        return Layer.merge(standInAnnouncementsLayer('ready'), keptOpeningSettingLayer);
      },
      onSome: ({ isOpeningPlayed, voice }) => {
        return Layer.merge(standInAnnouncementsLayer(voice), unkeptSettingLayer(isOpeningPlayed));
      },
    }),
  ),
);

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
export const standInServices = Layer.orDie(Layer.mergeAll(Layer.effect(StageInstall, standInInstall), Layer.effect(StageControl, standInStage), Layer.effect(LauncherUpdate, standInUpdate), standInOpeningLayer));
