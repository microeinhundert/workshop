import { RemoteAnswerUnreadable, RemoteCallRefused, RemoteCommandRefused, RemoteControlUnreachable, StageEndpoint, type StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Cause, Duration, Effect, ErrorReporter, Function, Option, pipe, Predicate, Ref, Schedule, Schema, Stream, SubscriptionRef } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { dialStage, isUnanswered, type StageConnection } from '#src/features/playback/api/stage-connection.ts';
import { isPortAnswering } from '#src/features/playback/api/stage-port.ts';
import { startStage } from '#src/features/playback/api/stage-process.ts';
import { StageEnded, StageNeverReady, StagePortTaken } from '#src/features/playback/model/playback-failures.ts';
import type { StageProgram } from '#src/features/playback/model/stage-control.ts';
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
 * Tells what the Stage does until the connection breaks or the Stage falls silent, and closes the connection then. It
 * fails where the Stage says something the client cannot read.
 */
const follow = Effect.fnUntraced(function* (board: StageBoard, { close, stageRemote, states }: StageConnection) {
  yield* Effect.addFinalizer(Function.constant(close));
  yield* Effect.acquireRelease(Ref.set(board.remote, Option.some(stageRemote)), () => {
    return Ref.set(board.remote, Option.none());
  });

  const told = states.pipe(
    Stream.map(runningOf),
    Stream.changesWith(isToldAlready),
    Stream.runForEach((run) => {
      return SubscriptionRef.set(board.run, run);
    }),
  );

  yield* Effect.raceFirst(told, untilSilent(stageRemote)).pipe(Effect.catchIf(isUnanswered, Function.constant(Effect.void)));
}, Effect.scoped);

/**
 * Follows the Stage over its first connection and then over one after the other, until one does not come about.
 */
const followOn = Effect.fnUntraced(function* (board: StageBoard, { connection, pid }: StartedStage) {
  const { reconnect } = yield* StageLimits;

  /**
   * Connects once more and follows the Stage from there.
   */
  const followAgain = Effect.gen(function* () {
    const next = yield* dialStage(pid, reconnect);

    yield* follow(board, next);
  });

  yield* follow(board, connection);

  return yield* Effect.forever(Effect.delay(followAgain, REDIAL_WAIT));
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
 * port already.
 */
const startConnected = Effect.fnUntraced(function* (program: StageProgram) {
  const stageEndpoint = yield* StageEndpoint;
  const isTaken = yield* isPortAnswering(stageEndpoint);

  if (isTaken) {
    return yield* StagePortTaken.make({});
  }

  const { ended, pid } = yield* startStage(program);
  const lost = Effect.andThen(ended, StageEnded.make({}));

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
 * Runs the Stage until it is lost, and gives what became of it once its process has ended. Its trace is that of its
 * start alone: the rest lasts for hours.
 */
export const runStage = Effect.fnUntraced(
  function* (board: StageBoard, program: StageProgram) {
    const started = yield* startConnected(program);

    return yield* Effect.raceFirst(started.lost, followOn(board, started));
  },
  Effect.catchTags({
    StageEnded: () => {
      return Effect.logWarning('stage_ended').pipe(Effect.as(StageRun.cases.Lost.make({})));
    },
    StagePortTaken: () => {
      return Effect.logWarning('stage_port_taken').pipe(Effect.as(StageRun.cases.PortTaken.make({})));
    },
    StageVersionUnsupported: () => {
      return Effect.logWarning('stage_version_unsupported').pipe(Effect.as(StageRun.cases.VersionMismatch.make({})));
    },
  }),
  Effect.scoped,
);
