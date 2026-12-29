import { NodeSocket } from '@effect/platform-node';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import type { RemoteEndpoint } from '@microeinhundert/perihelion-remote-control';
import { Array, Duration, Effect, Function, Predicate, Schema, String } from 'effect';
import { ChildProcess, type ChildProcessSpawner } from 'effect/process';
import { Socket } from 'effect/socket';

import { isAlive } from '#src/features/playback/api/stage-process.ts';

/**
 * How long a connection to this machine, or the list of who listens on it, may take.
 */
const LOOK_DEADLINE = Duration.seconds(3);

/**
 * Whether a connection got neither an answer nor a refusal in time.
 */
const isUnansweredLook = ({ reason }: Socket.SocketError) => {
  return Predicate.isTagged(reason, 'SocketOpenError') && reason.kind === 'Timeout';
};

/**
 * Whether Node says of a connection that it was refused, as on a port nothing listens on.
 */
const isRefusal = Schema.is(
  Schema.Struct({
    code: Schema.Literal('ECONNREFUSED'),
  }),
);

/**
 * Whether a connection was refused.
 */
const isRefusedLook = ({ reason }: Socket.SocketError) => {
  return Predicate.isTagged(reason, 'SocketOpenError') && isRefusal(reason.cause);
};

/**
 * Whether nothing has the Stage's port, which only a refused connection says: a program
 * that hangs neither answers nor refuses. A look without an answer is made once more
 * before the port counts as taken, since this program may have stood still itself.
 */
export const isPortFree = Effect.fn('isPortFree')(function* ({ host, webSocketPort }: RemoteEndpoint) {
  const socket = yield* NodeSocket.makeNet({
    host,
    openTimeout: LOOK_DEADLINE,
    port: webSocketPort,
  });

  return yield* Socket.readerBytes(socket).pipe(
    Effect.scoped,
    Effect.retry({
      times: 1,
      while: isUnansweredLook,
    }),
    Effect.match({
      onFailure: isRefusedLook,
      onSuccess: Function.constFalse,
    }),
  );
});

/**
 * Whether the Stage this program started is what listens on the port: `lsof` names the process group of every listener,
 * and a started Stage leads its own. A listener `lsof` does not show belongs to another user of the machine. Where
 * `lsof` cannot be run or says something else, as on a machine without it, the Stage counts as the listener while its
 * process is alive, since nothing else answered on the port before its start.
 */
export const isListening = Effect.fn('isListening')(function* (pid: ChildProcessSpawner.ProcessId, port: number) {
  const command = ChildProcess.make('lsof', ['-w', '-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-Fg'], {
    forceKillAfter: PROCESS_GRACE,
    stdin: 'ignore',
  });

  return yield* runBoundedProcess(command, LOOK_DEADLINE).pipe(
    Effect.filterOrFail(({ stderr }) => {
      return String.isEmpty(String.trim(stderr));
    }),
    Effect.map(({ stdout }) => {
      return Array.contains(String.split(stdout, '\n'), `g${pid}`);
    }),
    Effect.catch(() => {
      return isAlive(pid);
    }),
  );
});
