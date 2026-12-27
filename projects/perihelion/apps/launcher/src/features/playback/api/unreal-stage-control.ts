import { StageEndpoint, type StageRemote, TransportSeconds } from '@microeinhundert/perihelion-remote-control';
import { Cause, Context, Effect, ErrorReporter, Exit, FiberHandle, Layer, Option, Ref, Schema, SubscriptionRef } from 'effect';
import { ChildProcessSpawner } from 'effect/process';
import { Socket } from 'effect/socket';

import { runStage, type StageBoard } from '#src/features/playback/api/stage-session.ts';
import { StageCommandRefused } from '#src/features/playback/model/playback-failures.ts';
import { type FlashAnswer, StageControl, type Transport } from '#src/features/playback/model/stage-control.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';

/**
 * Reads a moment as one the transport takes, which refuses a number that is none.
 */
const decodeSeconds = Schema.decodeEffect(TransportSeconds);

/**
 * Whether the Stage starts or runs.
 */
const isUnderway = StageRun.isAnyOf(['Running', 'Starting']);

/**
 * Sends a command to the connected Stage; whatever keeps it from being taken is the cause of its refusal.
 */
const commanded = Effect.fnUntraced(
  function* <Failure>({ remote }: StageBoard, send: (stageRemote: StageRemote['Service']) => Effect.Effect<void, Failure>) {
    const connected = yield* Ref.get(remote);
    const stageRemote = yield* Effect.fromOption(connected);

    yield* send(stageRemote);
  },
  Effect.mapError((cause) => {
    return StageCommandRefused.make({
      cause,
    });
  }),
);

/**
 * Answers the warning of flashing light.
 */
const answerFlashWarningOn = (board: StageBoard) => {
  return Effect.fn('StageControl.answerFlashWarning')(function* ({ areSoftened }: FlashAnswer) {
    yield* commanded(board, (stageRemote) => {
      return stageRemote.setFlashes({
        areSoftened,
        isWarningGiven: true,
      });
    });
  });
};

/**
 * Moves the transport, at the rate the Stage plays at.
 */
const setTransportOn = (board: StageBoard) => {
  return Effect.fn('StageControl.setTransport')(function* ({ isPlaying, seconds }: Transport) {
    yield* commanded(board, (stageRemote) => {
      return Effect.gen(function* () {
        const moment = yield* decodeSeconds(seconds);
        const { rate } = yield* stageRemote.state;

        yield* stageRemote.setTransport({
          isPlaying,
          rate,
          seconds: moment,
        });
      });
    });
  });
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
 * Runs the Stage and tells what became of it, once its process has ended. Nobody waits for a run, so a failure of it is
 * logged and a crash of it reported here.
 */
const runToEnd = (board: StageBoard, executable: string) => {
  return runStage(board, executable).pipe(
    Effect.tapError((error) => {
      return Effect.logWarning('stage_lost').pipe(
        Effect.annotateLogs({
          reason: error._tag,
        }),
      );
    }),
    Effect.tapDefect((defect) => {
      return ErrorReporter.report(Cause.die(defect));
    }),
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
 * The control of the Stage as a process of its own, which the scope closes.
 */
const make = Effect.gen(function* () {
  const services = yield* Effect.map(Effect.context<RunServices>(), Context.pick(ChildProcessSpawner.ChildProcessSpawner, Socket.WebSocketConstructor));
  const stageEndpoint = yield* StageEndpoint;
  const stageLimits = yield* StageLimits;
  const fibers = yield* FiberHandle.make();

  const board: StageBoard = {
    remote: yield* Ref.make(Option.none<StageRemote['Service']>()),
    run: yield* SubscriptionRef.make<StageRun>(StageRun.cases.Stopped.make({})),
  };

  const start = Effect.fn('StageControl.start')(function* (executable: string) {
    const isIdle = yield* SubscriptionRef.modify(board.run, (run) => {
      if (isUnderway(run)) {
        return [false, run];
      }

      return [true, StageRun.cases.Starting.make({})];
    });

    if (isIdle) {
      yield* runToEnd(board, executable).pipe(Effect.provideService(StageEndpoint, stageEndpoint), Effect.provideService(StageLimits, stageLimits), Effect.provideContext(services), FiberHandle.run(fibers));
    }
  }, Effect.uninterruptible);

  return StageControl.of({
    answerFlashWarning: answerFlashWarningOn(board),
    changes: SubscriptionRef.changes(board.run),
    setTransport: setTransportOn(board),
    start,
    stop: FiberHandle.clear(fibers),
  });
});

/**
 * Runs the packaged Stage as a process of its own and plays its Show over Remote Control, at the `StageEndpoint` and
 * within the `StageLimits` of the context. Closing the layer's scope ends the process.
 */
export const unrealStageControlLayer = Layer.effect(StageControl, make);
