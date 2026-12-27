import { StageEndpoint, type StageRemote } from '@microeinhundert/perihelion-remote-control';
import { Duration, Effect, Function, Option, Ref, Schedule, Stream, SubscriptionRef } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { dialStage, isUnanswered } from '#src/features/playback/api/stage-connection.ts';
import { isPortAnswering } from '#src/features/playback/api/stage-port.ts';
import { startStage } from '#src/features/playback/api/stage-process.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';
import { StageRun } from '#src/features/playback/model/stage-run.ts';
import { isToldAlready, runningOf } from '#src/features/playback/model/stage-telling.ts';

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
 * Asks the Stage for a value again and again, and ends once it does not answer in time.
 */
const untilSilent = Effect.fnUntraced(function* (stageRemote: StageRemote['Service']) {
  const { answer, check } = yield* StageLimits;

  yield* stageRemote.readProperty('ControlSource').pipe(Effect.timeout(answer), Effect.repeat(Schedule.spaced(check)));
});

/**
 * Connects to the Stage and tells what it does until the connection breaks or the Stage falls silent. It fails where no
 * connection comes about within the limit, and where the Stage says something the client cannot read.
 */
const follow = Effect.fnUntraced(function* (board: StageBoard, pid: ChildProcessSpawner.ProcessId, limit: Duration.Duration) {
  const { stageRemote, states } = yield* dialStage(pid, limit);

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
 * Follows the Stage over one connection after the other, until one does not come about.
 */
const followOn = Effect.fnUntraced(function* (board: StageBoard, pid: ChildProcessSpawner.ProcessId) {
  const { reconnect, start } = yield* StageLimits;

  yield* follow(board, pid, start);

  return yield* Effect.forever(Effect.delay(follow(board, pid, reconnect), REDIAL_WAIT));
});

/**
 * Runs the Stage from the path of its program until it is lost, and gives what became of it once its process has ended.
 * It starts nothing where something else answers on the Stage's port already.
 */
export const runStage = Effect.fn('runStage')(
  function* (board: StageBoard, executable: string) {
    const stageEndpoint = yield* StageEndpoint;
    const isTaken = yield* isPortAnswering(stageEndpoint);

    if (isTaken) {
      return StageRun.cases.PortTaken.make({});
    }

    const { ended, pid } = yield* startStage(executable);

    yield* Effect.raceFirst(ended, followOn(board, pid));
    yield* Effect.logWarning('stage_ended');

    return StageRun.cases.Lost.make({});
  },
  Effect.catchTags({
    StagePortTaken: () => {
      return Effect.succeed(StageRun.cases.PortTaken.make({}));
    },
    StageVersionUnsupported: () => {
      return Effect.succeed(StageRun.cases.VersionMismatch.make({}));
    },
  }),
  Effect.scoped,
);
