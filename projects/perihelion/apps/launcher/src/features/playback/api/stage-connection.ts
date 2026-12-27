import { forAtMost } from '@microeinhundert/effect-kit';
import { RemoteControlUnreachable, type RemoteEndpoint, StageEndpoint, StageRemote, stateChanges, webSocketRemoteControlLayer } from '@microeinhundert/perihelion-remote-control';
import { Duration, Effect, Exit, Layer, Predicate, Schedule, Scope, Stream } from 'effect';
import type { ChildProcessSpawner } from 'effect/process';

import { isListening, isPortAnswering } from '#src/features/playback/api/stage-port.ts';
import { isAlive } from '#src/features/playback/api/stage-process.ts';
import { StagePortTaken } from '#src/features/playback/model/playback-failures.ts';
import { StageLimits } from '#src/features/playback/model/stage-limits.ts';

/**
 * How long the first wait between two attempts to connect is; each next one is longer.
 */
const FIRST_WAIT = Duration.millis(100);

/**
 * How long a wait between two attempts to connect may become.
 */
const LONGEST_WAIT = Duration.seconds(1);

/**
 * When an attempt to connect is made again: soon at first, then every {@link LONGEST_WAIT}.
 */
const DIAL_SCHEDULE = Schedule.min([Schedule.exponential(FIRST_WAIT), Schedule.spaced(LONGEST_WAIT)]);

/**
 * Whether a failure says that the Stage does not answer yet, or no longer: nothing listens, no answer came in time, or
 * its map has not loaded.
 */
export const isUnanswered = Predicate.or(Predicate.isTagged('RemoteCallRefused'), Predicate.or(Predicate.isTagged('RemoteControlUnreachable'), Predicate.isTagged('TimeoutError')));

/**
 * Fails where what listens on the port is not the Stage of the process. Where that process has ended, or nothing
 * listens any more, the Stage is only unreachable: whoever listens came after it, and the session is about to see its
 * end.
 */
const refuseOther = Effect.fnUntraced(function* (endpoint: RemoteEndpoint, pid: ChildProcessSpawner.ProcessId) {
  const isOwn = yield* isListening(pid, endpoint.webSocketPort);

  if (isOwn) {
    return;
  }

  const isLeft = yield* isAlive(pid);
  const isAnswering = yield* isPortAnswering(endpoint);

  if (!isLeft || !isAnswering) {
    return yield* RemoteControlUnreachable.make({
      message: 'The Stage no longer listens on its port.',
    });
  }

  return yield* StagePortTaken.make({});
});

/**
 * Fails after an attempt that came to nothing where the port answers for something else than the Stage of the process,
 * such as a program that speaks no WebSocket.
 */
const refuseSilentOther = Effect.fnUntraced(function* (endpoint: RemoteEndpoint, pid: ChildProcessSpawner.ProcessId) {
  const isAnswering = yield* isPortAnswering(endpoint);

  if (isAnswering) {
    yield* refuseOther(endpoint, pid);
  }
});

/**
 * Connects to the endpoint once, for the scope, and waits for the Stage's first state. Who listens is asked before
 * anything is said to it, and the state is asked of a Stage of the client's own version alone.
 */
const connect = Effect.fnUntraced(function* (endpoint: RemoteEndpoint, pid: ChildProcessSpawner.ProcessId) {
  const connection = yield* Layer.build(webSocketRemoteControlLayer(endpoint));

  yield* refuseOther(endpoint, pid);

  // Made here and not by its layer, which would be shared with the connections before.
  const stageRemote = yield* Effect.provideContext(StageRemote.make, connection);

  yield* stageRemote.state;

  return {
    stageRemote,
    states: Stream.provideContext(stateChanges, connection),
  };
});

/**
 * Closes the scope of an attempt that came to nothing.
 */
const closeFailed = (scope: Scope.Closeable) => {
  return <Success, Failure>(exit: Exit.Exit<Success, Failure>) => {
    if (Exit.isSuccess(exit)) {
      return Effect.void;
    }

    return Scope.close(scope, exit);
  };
};

/**
 * A connection to the Stage, which lasts until it is closed, and as long as the scope of its caller at most.
 */
export interface StageConnection {
  readonly close: Effect.Effect<void>;
  readonly stageRemote: StageRemote['Service'];
  /**
   * The Stage's state, now and from now on.
   */
  readonly states: Stream.Stream<Stream.Success<typeof stateChanges>, Stream.Error<typeof stateChanges>>;
}

/**
 * Runs an attempt whose resources last until its result is closed where it succeeds, and as long as the scope of the
 * caller at most. They end with it where it fails.
 */
const attempted = <Success extends object, Failure, Requirements>(attempt: Effect.Effect<Success, Failure, Requirements>) => {
  return Effect.uninterruptibleMask(
    Effect.fnUntraced(function* (restore) {
      const outer = yield* Effect.scope;
      const scope = yield* Scope.fork(outer);

      const opened = yield* restore(attempt).pipe(Scope.provide(scope), Effect.onExit(closeFailed(scope)));

      return {
        ...opened,
        close: Scope.close(scope, Exit.void),
      };
    }),
  );
};

/**
 * Connects to the Stage of the process, trying again until it answers or the limit has passed. What an attempt opened
 * is closed before the next one.
 */
export const dialStage = Effect.fn('dialStage')(function* (pid: ChildProcessSpawner.ProcessId, limit: Duration.Duration) {
  const stageEndpoint = yield* StageEndpoint;
  const { answer } = yield* StageLimits;

  return yield* connect(stageEndpoint, pid).pipe(
    Effect.timeout(answer),
    attempted,
    Effect.tapErrorTag(['RemoteControlUnreachable', 'TimeoutError'], () => {
      return refuseSilentOther(stageEndpoint, pid);
    }),
    Effect.retry({
      schedule: forAtMost(limit)(DIAL_SCHEDULE),
      while: isUnanswered,
    }),
  );
});
