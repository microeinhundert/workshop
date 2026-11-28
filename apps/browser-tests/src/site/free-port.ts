import { NodeSocketServer } from '@effect/platform-node';
import { Effect } from 'effect';
import { NetAddress } from 'effect/net';

/**
 * Where a free port is looked for: the loopback interface, which the dev server listens on.
 */
const LOOPBACK = {
  host: '127.0.0.1',
  port: 0,
};

/**
 * A port of the loopback interface that nothing listens on: the one the operating system gives a listener on port 0,
 * closed again before this returns, so a dev server can take it. Two runs at once never get the same port, as they
 * would with a fixed one.
 */
export const freePort = Effect.gen(function* () {
  const listener = yield* NodeSocketServer.make(LOOPBACK);

  if (!NetAddress.isInetAddress(listener.address)) {
    return yield* Effect.die('A TCP listener has an internet address.');
  }

  return listener.address.port;
}).pipe(Effect.scoped);
