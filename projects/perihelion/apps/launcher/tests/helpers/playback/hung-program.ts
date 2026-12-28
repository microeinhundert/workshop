import { NodeSocket } from '@effect/platform-node';
import { PROCESS_GRACE, runProcess, unindent } from '@microeinhundert/effect-kit';
import type { RemoteEndpoint } from '@microeinhundert/perihelion-remote-control';
import { inRealTime } from '@microeinhundert/test-kit';
import { Duration, Effect, Function, Predicate, Schedule } from 'effect';
import { ChildProcess } from 'effect/process';
import { Socket } from 'effect/socket';

import { programOf } from '#tests/helpers/playback/stage-fixtures.ts';

/**
 * How long a connection may take before the queue of the program counts as full.
 */
const OPENING = Duration.millis(300);

/**
 * How long the program may take until it listens.
 */
const LOADING = Duration.seconds(25);

/**
 * Connects to the endpoint for the scope, and fails where nothing takes the connection in time.
 */
const connected = Effect.fnUntraced(function* ({ host, webSocketPort }: RemoteEndpoint) {
  const socket = yield* NodeSocket.makeNet({
    host,
    openTimeout: OPENING,
    port: webSocketPort,
  });

  yield* Effect.asVoid(Socket.readerBytes(socket));
});

/**
 * Whether nothing took a connection in time, as where the queue is full; one that is refused means the program is gone.
 */
const isUnanswered = ({ reason }: Socket.SocketError) => {
  return Predicate.isTagged(reason, 'SocketOpenError') && reason.kind === 'Timeout';
};

/**
 * Starts a program that listens at the endpoint and then hangs, for the scope, and fills its queue: the Mac answers for
 * it while a connection still fits in, and whoever connects after that gets neither an answer nor a refusal.
 */
export const hungProgram = Effect.fnUntraced(function* (endpoint: RemoteEndpoint) {
  const executable = yield* programOf(unindent`
    #!/usr/bin/env node
    import { createServer } from 'node:net';

    createServer().listen({ backlog: 1, host: '${endpoint.host}', port: ${endpoint.webSocketPort} }, () => {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
    });
  `);

  const command = ChildProcess.make(executable, [], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  yield* Effect.forkScoped(runProcess(command));

  yield* connected(endpoint).pipe(Effect.retry(Schedule.spaced(Duration.millis(50))), inRealTime('the program listening', LOADING));

  // Linux takes one more than it was asked to.
  yield* connected(endpoint).pipe(Effect.forever, Effect.catchIf(isUnanswered, Function.constant(Effect.void)), inRealTime('the queue of the program being full', LOADING));
});
