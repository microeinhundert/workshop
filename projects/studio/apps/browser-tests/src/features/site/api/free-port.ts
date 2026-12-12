import { NodeSocketServer } from '@effect/platform-node';
import { Effect, Function, Option } from 'effect';
import { NetAddress } from 'effect/net';

/**
 * The host the Site is reached at and its dev server listens on: the probe for a free port and the origin both use it,
 * so a port free for the probe is free where the dev server binds, whichever address `localhost` resolves to.
 */
export const SITE_HOST = 'localhost';

/**
 * The origin of a Site whose dev server listens on `port`.
 */
export const siteOrigin = (port: number) => {
  return `http://${SITE_HOST}:${port}`;
};

/**
 * Where a free port is looked for: the Site's host, where the OS picks the port.
 */
const PROBE = {
  host: SITE_HOST,
  port: 0,
};

/**
 * What picking a free port can fail with.
 */
export type FreePortFailure = Effect.Error<typeof freePort>;

/**
 * A port of the Site's host that nothing listens on: the one the operating system gives a listener on port 0,
 * closed again before this returns, so a dev server can take it. Two runs at once rarely get the same port, as they
 * would with a fixed one; another process can still take it between this probe and the dev server, which the port
 * check before the server starts then reports.
 */
export const freePort = Effect.gen(function* () {
  const listener = yield* NodeSocketServer.make(PROBE);

  if (!NetAddress.isInetAddress(listener.address)) {
    return yield* Effect.die('A TCP listener has an internet address.');
  }

  return listener.address.port;
}).pipe(Effect.scoped);

/**
 * How a start that finds its port taken picks another one: only a port that was picked can be replaced; a port the
 * caller chose is theirs, and a start that cannot take it fails.
 */
export const repickPort = (chosen: Option.Option<number>) => {
  return Option.match(chosen, {
    onNone: () => {
      return Option.some(freePort);
    },
    onSome: Function.constant(Option.none()),
  });
};

/**
 * The port a Site's dev server takes: the one the caller chose, or a free one.
 */
export const sitePort = (chosen: Option.Option<number>) => {
  return Option.match(chosen, {
    onNone: Function.constant(freePort),
    onSome: Effect.succeed,
  });
};
