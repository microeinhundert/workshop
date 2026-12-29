import { crashReporterFor } from '@microeinhundert/effect-kit';
import { type ShowStart, StageEndpoint, type StageRemote, StageTransport } from '@microeinhundert/perihelion-remote-control';
import type { VersionStarter, VersionTrial } from '@microeinhundert/updates';
import { Cause, Context, Effect, Exit, FiberHandle, Layer, Option, Predicate, Ref, Schema, Struct, SubscriptionRef, Tuple } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { Socket } from 'effect/socket';

import { isRunFailure, runStage, type StageBoard } from '#src/features/playback/api/stage-session.ts';
import { type StageCommandFailure, StageCommandRefused, StageCommandUnanswered } from '#src/features/playback/model/playback-failures.ts';
import { type FlashAnswer, StageControl, type TransportMove } from '#src/features/playback/model/stage-control.ts';
import { StageEnvironment } from '#src/features/playback/model/stage-environment.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { traced } from '#src/shared/lib/launcher-trace.ts';

/**
 * Reads a move as one the transport takes, which refuses a moment that is no number.
 */
const decodeTransport = Schema.decodeEffect(StageTransport);

/**
 * Whether the Stage starts or runs.
 */
const isUnderway = StageRun.isAnyOf(['Running', 'Starting']);

/**
 * Whether a failure leaves open what the Stage did with a command
 * that was sent to it: no answer came, or none that can be read.
 */
const isLeftOpen = Predicate.or(Predicate.isTagged('RemoteControlUnreachable'), Predicate.isTagged('RemoteAnswerUnreadable'));

/**
 * Sends a command to the connected Stage. Whatever keeps it from being
 * taken, or its answer from coming, is the cause of the failure.
 */
const commanded = Effect.fnUntraced(
  function* <Failure>({ remote }: StageBoard, send: (stageRemote: StageRemote['Service']) => Effect.Effect<void, Failure>) {
    const connected = yield* Ref.get(remote);
    const stageRemote = yield* Effect.fromOption(connected);

    yield* send(stageRemote);
  },
  Effect.mapError((cause): StageCommandFailure => {
    if (isLeftOpen(cause)) {
      return StageCommandUnanswered.make({
        cause,
      });
    }

    return StageCommandRefused.make({
      cause,
    });
  }),
);

/**
 * Answers the warning of flashing light.
 */
const answerFlashWarningOn = (board: StageBoard) => {
  return Effect.fnUntraced(function* ({ areSoftened }: FlashAnswer) {
    yield* commanded(board, (stageRemote) => {
      return stageRemote.setFlashes({
        areSoftened,
        isWarningGiven: true,
      });
    });
  }, traced('show.flash_warning'));
};

/**
 * Moves the transport. Its rate is left out, so it stays as it is.
 */
const setTransportOn = (board: StageBoard) => {
  return Effect.fnUntraced(function* (move: TransportMove) {
    yield* commanded(board, (stageRemote) => {
      return Effect.gen(function* () {
        const command = yield* decodeTransport(move);

        yield* stageRemote.setTransport(command);
      });
    });
  }, traced('show.transport'));
};

/**
 * Starts the Show from its beginning.
 */
const startShowOn = (board: StageBoard) => {
  return Effect.fnUntraced(function* (start: ShowStart) {
    yield* commanded(board, ({ startShow }) => {
      return startShow(start);
    });
  }, traced('show.start'));
};

/**
 * Ends the Opening that plays.
 */
const skipOpeningOn = (board: StageBoard) => {
  return commanded(board, Struct.get('skipOpening')).pipe(traced('show.skip_opening'));
};

/**
 * What the Launcher knows of the Stage once its run has ended: closed where it was asked to, lost where it failed.
 */
const lastRunOf = <Failure>(exit: Exit.Exit<StageRun, Failure>) => {
  return Exit.match(exit, {
    onFailure: (cause): StageRun => {
      if (Cause.hasInterruptsOnly(cause)) {
        return StageRun.cases.Stopped.make({});
      }

      return StageRun.cases.Lost.make({});
    },
    onSuccess: (run) => {
      return run;
    },
  });
};

/**
 * Reports a crash of a run, but for the failure it may have come after.
 */
const reportCrash = crashReporterFor(isRunFailure);

/**
 * Runs one Version of the Stage. A failure of it is logged here, since the starter may go on with another Version.
 */
const runLogged = (board: StageBoard) => {
  return (trial: VersionTrial) => {
    return runStage(board, trial).pipe(
      Effect.tapError((error) => {
        return Effect.logWarning('stage_lost').pipe(
          Effect.annotateLogs({
            reason: error._tag,
          }),
        );
      }),
    );
  };
};

/**
 * Runs the Stage and tells what became of it, once its process has ended: of the last Version where the starter goes on
 * from one that failed to another. Nobody waits for a run, so a crash of it is reported here.
 */
const runToEnd = (board: StageBoard, starter: VersionStarter) => {
  return starter.run(runLogged(board)).pipe(
    Effect.tapCauseIf(Cause.hasDies, reportCrash),
    Effect.onExit((exit) => {
      return SubscriptionRef.set(board.run, lastRunOf(exit));
    }),
  );
};

/**
 * What a run of the Stage needs.
 */
type RunServices = ChildProcessSpawner.ChildProcessSpawner | Socket.WebSocketConstructor;

/**
 * What gives a run of the Stage, whoever starts it, what this layer was made with.
 */
const runWithServices = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<RunServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, Socket.WebSocketConstructor));
  const stageEndpoint = yield* StageEndpoint;
  const stageEnvironment = yield* StageEnvironment;
  const stageLimits = yield* StageLimits;

  return <Success, Failure>(running: Effect.Effect<Success, Failure, RunServices>) => {
    return running.pipe(Effect.provideService(StageEndpoint, stageEndpoint), Effect.provideService(StageEnvironment, stageEnvironment), Effect.provideService(StageLimits, stageLimits), Effect.provideContext(services));
  };
});

/**
 * What a start makes of the state of a Stage: the starter to run with the state it begins
 * in, or neither where one is underway already, and then the starter is not asked for.
 */
const startedFrom = <Failure>(starter: Effect.Effect<VersionStarter, Failure>) => {
  return (run: StageRun) => {
    if (isUnderway(run)) {
      return Effect.succeed(Tuple.make(Option.none<VersionStarter>(), Option.none<StageRun>()));
    }

    return Effect.map(starter, (given) => {
      return Tuple.make(Option.some(given), Option.some<StageRun>(StageRun.cases.Starting.make({})));
    });
  };
};

/**
 * The control of the Stage as a process of its own, which the scope closes.
 */
const make = Effect.gen(function* () {
  const withServices = yield* runWithServices;
  const fibers = yield* FiberHandle.make();

  const board: StageBoard = {
    remote: yield* Ref.make(Option.none<StageRemote['Service']>()),
    run: yield* SubscriptionRef.make<StageRun>(StageRun.cases.Stopped.make({})),
  };

  /**
   * Asks for the starter and runs it where no Stage is underway. Where there is none, the Stage stays as it is.
   */
  const start = Effect.fn('StageControl.start')(function* <Failure>(starter: Effect.Effect<VersionStarter, Failure>) {
    const started = yield* SubscriptionRef.modifySomeEffect(board.run, startedFrom(starter));

    if (Option.isSome(started)) {
      yield* withServices(runToEnd(board, started.value)).pipe(FiberHandle.run(fibers));
    }
  }, Effect.uninterruptible);

  return StageControl.of({
    answerFlashWarning: answerFlashWarningOn(board),
    changes: SubscriptionRef.changes(board.run),
    setTransport: setTransportOn(board),
    skipOpening: skipOpeningOn(board),
    start,
    startShow: startShowOn(board),
    stop: FiberHandle.clear(fibers).pipe(traced('stage.stop')),
  });
});

/**
 * Runs the packaged Stage as a process of its own and plays its Show over Remote Control, at the `StageEndpoint`, with
 * the `StageEnvironment` and within the `StageLimits` of the context. Closing the layer's scope ends the process.
 */
export const unrealStageControlLayer = Layer.effect(StageControl, make);
