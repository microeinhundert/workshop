import { NodeSocketServer } from '@effect/platform-node';
import { inject } from '@effect/vitest';
import { Effect, Function, Predicate } from 'effect';

/**
 * The abstract socket name the probe binds, apart from every checkout's mutex (`socketName` of
 * `src/shared/lib/build-lock-socket.ts`).
 */
const PROBE_NAME = '\u0000bundle-freshness-abstract-name-probe';

/**
 * Whether a refused bind found the name in use, which only a system that binds such names can say: another run's probe
 * holds it at the moment.
 */
const isNameInUse = (cause: unknown) => {
  return Predicate.hasProperty(cause, 'code') && cause.code === 'EADDRINUSE';
};

/**
 * Whether the system binds an abstract socket name (a leading NUL byte), as only the Linux kernel does: elsewhere the
 * bind is refused (`EINVAL` on macOS), and the build lock's socket mutex steps aside for its folder protocol.
 */
export const probeAbstractSocketNames = NodeSocketServer.make({
  path: PROBE_NAME,
}).pipe(
  Effect.as(true),
  Effect.catchReasons('SocketServerError', {
    SocketServerOpenError: ({ cause }) => {
      return Effect.succeed(isNameInUse(cause));
    },
  }),
  Effect.orElseSucceed(Function.constFalse),
  Effect.scoped,
);

/**
 * Whether the system binds abstract socket names, as the global setup `abstract-socket-names-probe.ts` probed it before
 * the suites loaded; a test of the socket mutex holding skips with `it.effect.skipIf(!canBindAbstractSocketNames())`,
 * since where no such name binds there is no mutex to hold.
 */
export const canBindAbstractSocketNames = () => {
  return inject('canBindAbstractSocketNames');
};
