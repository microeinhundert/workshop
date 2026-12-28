import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandRefused, RemoteControlUnreachable, StageEndpoint, type StageRemote } from '@microeinhundert/perihelion-remote-control';
import type { VersionTrial } from '@microeinhundert/updates';
import { Cause, Duration, Effect, ErrorReporter, Function, Option, pipe, Predicate, Ref, Schedule, Schema, Stream, SubscriptionRef } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { dialStage, isUnanswered, type StageConnection } from '#src/features/playback/api/stage-connection.ts';
import { isPortAnswering } from '#src/features/playback/api/stage-port.ts';
import { startStage } from '#src/features/playback/api/stage-process.ts';
import { type StageEnded, StageNeverReady, StagePortTaken } from '#src/features/playback/model/playback-failures.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { isToldAlready, runningOf } from '#src/features/playback/model/stage-telling.ts';
import { traced } from '#src/shared/lib/launcher-trace.ts';

/**
 * How long a Stage whose connection broke is left before it is dialled again.
 */
const REDIAL_WAIT = Duration.millis(250);

/**
 * What a session of the Stage writes and the control of it reads: the client of the Stage while it is connected, and
 * what the Launcher knows of the Stage.
 */
export interface StageBoard {
  readonly remote: Ref.Ref<Option.Option<StageRemote['Service']>>;
  readonly run: SubscriptionRef.SubscriptionRef<StageRun>;
}

/**
 * A Stage that has started and answers.
 */
interface StartedStage {
  readonly connection: StageConnection;
  /**
   * Waits until its process has ended, and fails then.
   */
  readonly lost: Effect.Effect<never, StageEnded>;
  readonly pid: ChildProcessSpawner.ProcessId;
}

/**
 * Asks the Stage for a value again and again, and ends once it does not answer in time.
 */
const untilSilent = Effect.fnUntraced(function* (stageRemote: StageRemote['Service']) {
  const { answer, check } = yield* StageLimits;

  yield* stageRemote.readProperty('ControlSource').pipe(Effect.timeout(answer), Effect.repeat(Schedule.spaced(check)));
});

/**
 * Tells what the Stage does until the connection breaks or the Stage falls silent, and closes the connection then. Its
 * Version works as soon as there is something to tell. It fails where the Stage says something the client cannot read.
 */
const follow = Effect.fnUntraced(function* (board: StageBoard, { working }: VersionTrial, { close, stageRemote, states }: StageConnection) {
  yield* Effect.addFinalizer(Function.constant(close));
  yield* Effect.acquireRelease(Ref.set(board.remote, Option.some(stageRemote)), () => {
    return Ref.set(board.remote, Option.none());
  });

  const told = states.pipe(
    Stream.map(runningOf),
    Stream.changesWith(isToldAlready),
    Stream.runForEach((run) => {
      return Effect.andThen(working, SubscriptionRef.set(board.run, run));
    }),
  );

  yield* Effect.raceFirst(told, untilSilent(stageRemote)).pipe(Effect.catchIf(isUnanswered, Function.constant(Effect.void)));
}, Effect.scoped);

/**
 * Follows the Stage over its first connection and then over one after the other, until one does not come about.
 */
const followOn = Effect.fnUntraced(function* (board: StageBoard, trial: VersionTrial, { connection, pid }: StartedStage) {
  const { reconnect } = yield* StageLimits;

  /**
   * Connects once more and follows the Stage from there.
   */
  const followAgain = Effect.gen(function* () {
    const next = yield* dialStage(pid, reconnect);

    yield* follow(board, trial, next);
  });

  yield* follow(board, trial, connection);

  // The schedule waits before the first time too. It has no end, which only `Effect.never` tells the types.
  return yield* Effect.andThen(Effect.schedule(followAgain, Schedule.spaced(REDIAL_WAIT)), Effect.never);
});

/**
 * Connects to a Stage that has just started. One that runs and never answers is an error of its own, reported here and
 * so within the trace of the start: a Stage that hangs before its first picture tells nobody of it.
 */
const dialStarted = Effect.fnUntraced(function* (pid: ChildProcessSpawner.ProcessId) {
  const { start } = yield* StageLimits;

  return yield* dialStage(pid, start).pipe(
    Effect.catchIf(isUnanswered, (cause) => {
      return StageNeverReady.make({
        cause,
        message: `The Stage did not get ready within ${Duration.format(start)} of its start.`,
      });
    }),
    Effect.tapErrorTag('StageNeverReady', (failure) => {
      return ErrorReporter.report(Cause.fail(failure));
    }),
  );
});

/**
 * Starts the Stage and connects to it, for the scope. It starts nothing where something else answers on the Stage's
 * port already, which says nothing of the Version. One whose program cannot be started has failed.
 */
const startConnected = Effect.fnUntraced(function* (trial: VersionTrial) {
  const stageEndpoint = yield* StageEndpoint;
  const isTaken = yield* isPortAnswering(stageEndpoint);

  if (isTaken) {
    return yield* StagePortTaken.make({});
  }

  yield* trial.begun;

  const { lost, pid } = yield* startStage(trial).pipe(
    Effect.tapError(() => {
      return trial.failed;
    }),
  );

  const started: StartedStage = {
    connection: yield* Effect.raceFirst(lost, dialStarted(pid)),
    lost,
    pid,
  };

  return started;
}, traced('stage.start'));

/**
 * Whether something is a failure a run of the Stage may end with.
 */
export const isRunFailure = pipe(Schema.is(Schema.Union([RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandRefused, RemoteControlUnreachable, StageNeverReady])), Predicate.or(Predicate.isTagged('PlatformError')), Predicate.or(Cause.isTimeoutError));

/**
 * What becomes of a Stage whose process has ended. Its Version failed only where the end was a fault: a person may also
 * have closed the window of the Stage, which says nothing against it.
 */
const endedRun = Effect.fnUntraced(function* ({ hasFault, status }: StageEnded, { failed }: VersionTrial) {
  yield* Effect.when(failed, Effect.succeed(hasFault));
  yield* Effect.logWarning('stage_ended').pipe(
    Effect.annotateLogs({
      status,
    }),
  );

  return StageRun.cases.Lost.make({});
});

/**
 * Runs the Stage until it is lost, says how its start goes, and gives what became of it once its process has ended. Its
 * trace is that of its start alone: the rest lasts for hours.
 */
export const runStage = Effect.fnUntraced(
  function* (board: StageBoard, trial: VersionTrial) {
    const started = yield* startConnected(trial);

    return yield* Effect.raceFirst(started.lost, followOn(board, trial, started));
  },
  (running, _board, trial) => {
    return Effect.catchTags(running, {
      StageEnded: (ended) => {
        return endedRun(ended, trial);
      },
      StagePortTaken: () => {
        return Effect.logWarning('stage_port_taken').pipe(Effect.as(StageRun.cases.PortTaken.make({})));
      },
      StageVersionUnsupported: () => {
        return trial.failed.pipe(Effect.andThen(Effect.logWarning('stage_version_unsupported')), Effect.as(StageRun.cases.VersionMismatch.make({})));
      },
    });
  },
  Effect.scoped,
);
