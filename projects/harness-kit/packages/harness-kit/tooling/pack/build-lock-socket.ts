import { NodeSocketServer } from '@effect/platform-node';
import { Effect, Function, Hash, Predicate } from 'effect';
import type { SocketServer } from 'effect/socket';

/**
 * The name of the checkout's socket mutex: an abstract name of the Linux kernel (a leading NUL byte, no file on any
 * disk), made from the checkout's path so that two checkouts do not hold each other. Two hashes of the path make the name
 * long enough that a clash of two paths is unlikely, and a clash only makes two checkouts wait for each other for a
 * moment.
 */
const socketName = (root: string) => {
  const high = Hash.string(root).toString(16);
  const low = Hash.string(`${root}\u0000harness-kit`).toString(16);

  return `\u0000harness-kit-build-lock-${high}-${low}`;
};

/**
 * Whether a failed bind says that another process holds the name (`EADDRINUSE`), and not that the system cannot bind such
 * a name at all (no abstract names, a refused call).
 */
const isBound = (error: SocketServer.SocketServerError) => {
  const { cause } = error.reason;

  return Predicate.hasProperty(cause, 'code') && cause.code === 'EADDRINUSE';
};

/**
 * Binds the checkout's socket for the scope: the system lets one process bind a name, and releases it the moment that
 * process ends, however it ends. Gives true where this run holds it; false where another process does; where the system
 * cannot bind such a name, true as well, so that the folder protocol of `build-lock-guard.ts` alone decides.
 */
const bind = (root: string) => {
  return NodeSocketServer.make({
    path: socketName(root),
  }).pipe(
    Effect.as(true),
    Effect.catchIf(isBound, () => {
      return Effect.succeed(false);
    }),
    Effect.orElseSucceed(Function.constTrue),
  );
};

/**
 * Runs the attempt while this run holds the checkout's socket mutex, and gives its answer; false, with no attempt, where
 * another process holds the mutex. The system releases a mutex whose holder was killed at once, so only a holder that is
 * stopped for ever keeps it, and no one judges a holder by looking at it.
 */
export const underSocketMutex = Effect.fn('underSocketMutex')(function* <Failure, Services>(root: string, attempt: Effect.Effect<boolean, Failure, Services>) {
  const held = yield* bind(root);

  if (!held) {
    return false;
  }

  return yield* attempt;
}, Effect.scoped);
