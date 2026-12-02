import { NodeSocketServer } from '@effect/platform-node';
import { Effect, Function, Option } from 'effect';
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
 * closed again before this returns, so a dev server can take it. Two runs at once rarely get the same port, as they
 * would with a fixed one; another process can still take it between this probe and the dev server, which the port
 * check before the server starts then reports.
 */
export const freePort = Effect.gen(function* () {
  const listener = yield* NodeSocketServer.make(LOOPBACK);

  if (!NetAddress.isInetAddress(listener.address)) {
    return yield* Effect.die('A TCP listener has an internet address.');
  }

  return listener.address.port;
}).pipe(Effect.scoped);

/**
 * The port a Site's dev server takes: the one the caller chose, or a free one.
 */
export const sitePort = (chosen: Option.Option<number>) => {
  return Option.match(chosen, {
    onNone: Function.constant(freePort),
    onSome: Effect.succeed,
  });
};
