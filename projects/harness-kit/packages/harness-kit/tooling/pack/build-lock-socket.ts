import { NodeSocketServer } from '@effect/platform-node';
import { Effect, Function, Predicate, String } from 'effect';
import { Digest } from 'effect/crypto';

/**
 * How many hexadecimal digits of the digest the name of the socket keeps.
 */
const NAME_LENGTH = 32;

/**
 * The name of the checkout's socket mutex: an abstract name of the Linux kernel (a leading NUL byte, no file on any
 * disk), made from the SHA-256 digest of the checkout's path, which stays the same across versions (a hash of the
 * language runtime is not promised to), so that two checkouts do not hold each other. A clash of two paths is unlikely,
 * and only makes two checkouts wait for each other for a moment.
 */
export const socketName = Effect.fn('socketName')(function* (root: string) {
  const digest = yield* Digest.Digest;
  const hex = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(root));

  return `\u0000harness-kit-build-lock-${String.slice(hex, 0, NAME_LENGTH)}`;
});

/**
 * The code of the system error a failed bind carries, where it carries one.
 */
const codeOf = (cause: unknown) => {
  if (Predicate.hasProperty(cause, 'code') && Predicate.isString(cause.code)) {
    return cause.code;
  }

  return 'unknown';
};

/**
 * Logs that the system cannot bind such a name, so that the run goes on under the folder protocol alone, and says so.
 */
const unavailable = (cause: unknown) => {
  return Effect.logWarning('build_lock_socket_unavailable').pipe(
    Effect.annotateLogs({
      cause: codeOf(cause),
    }),
    Effect.as(true),
  );
};

/**
 * The answer to a refused bind: false where another process holds the name (`EADDRINUSE`), true, with a warning, where the
 * system cannot bind such a name at all.
 */
const refused = (cause: unknown) => {
  if (codeOf(cause) !== 'EADDRINUSE') {
    return unavailable(cause);
  }

  return Effect.succeed(false);
};

/**
 * Binds the name for the scope: the system lets one process bind a name, and releases it the moment that process ends,
 * however it ends. Gives true where this run holds it; false where another process does (`EADDRINUSE`); where the system
 * cannot bind such a name (no abstract names, a refused call), true as well, with a warning, so that the folder protocol
 * of `build-lock-guard.ts` alone decides.
 */
export const bindName = (name: string) => {
  return NodeSocketServer.make({
    path: name,
  }).pipe(
    Effect.as(true),
    Effect.catchReasons('SocketServerError', {
      SocketServerOpenError: ({ cause }) => {
        return refused(cause);
      },
      SocketServerUnknownError: ({ cause }) => {
        return unavailable(cause);
      },
    }),
    Effect.orElseSucceed(Function.constTrue),
  );
};

/**
 * Runs the attempt while this run holds the checkout's socket mutex, and gives its answer; false, with no attempt, where
 * another process holds the mutex. The system releases a mutex whose holder was killed at once, so only a holder that is
 * stopped for ever keeps it, and no one judges a holder by looking at it. The mutex excludes only the runs of one host and
 * network namespace whose bind succeeds.
 */
export const underSocketMutex = Effect.fn('underSocketMutex')(function* <Failure, Services>(root: string, attempt: Effect.Effect<boolean, Failure, Services>) {
  const name = yield* socketName(root);
  const held = yield* bindName(name);

  if (!held) {
    return false;
  }

  return yield* attempt;
}, Effect.scoped);
