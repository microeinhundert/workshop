import { Effect, Exit, Function, Option, Scope, String } from 'effect';

/**
 * How many times a start that finds its picked port taken is tried again on another port.
 */
const PORT_RETRIES = 4;

/**
 * What both the port check and Vite (`--strictPort`: "Port 41757 is already in use") say when the port is taken.
 */
export const PORT_TAKEN_TEXT = 'is already in use';

/**
 * What a start failure tells: a message to look the port-taken text up in.
 */
interface Failing {
  readonly message: string;
}

/**
 * Whether a start failed because its port was taken: the port check or the dev server said so.
 */
export const failedOnTakenPort = (failure: Failing) => {
  return String.includes(failure.message, PORT_TAKEN_TEXT);
};

/**
 * How a start is retried: what starts on a port, the port to start on first, and where another port comes from.
 */
interface PortRetry<Success, Failure, Requirements, PickFailure> {
  readonly port: number;
  /**
   * Yields another free port for a start whose port another process took; none for a port the caller chose, which
   * fails at once.
   */
  readonly repick: Option.Option<Effect.Effect<number, PickFailure>>;
  readonly retries?: number;
  readonly start: (port: number) => Effect.Effect<Success, Failure, Requirements>;
}

/**
 * Starts once on `port` in a scope of its own, which closes when the start fails, so a failed attempt leaves nothing
 * of its dev server behind before the next one.
 */
const startOnce = Effect.fnUntraced(function* <Success, Failure, Requirements>(start: (port: number) => Effect.Effect<Success, Failure, Requirements>, port: number) {
  const scope = yield* Scope.Scope;
  const attempt = yield* Scope.fork(scope);

  return yield* start(port).pipe(
    Scope.provide(attempt),
    Effect.onError((cause) => {
      return Scope.close(attempt, Exit.failCause(cause));
    }),
  );
});

/**
 * Starts on `port`; when the start fails because the port was taken (another run's dev server bound the port that was
 * probed free and released), starts again on a port `repick` yields, up to `PORT_RETRIES` times. Any other failure, and
 * a port that was chosen (no `repick`), fails at once.
 */
export const retryingTakenPort = <Success, Failure extends Failing, Requirements, PickFailure>(options: PortRetry<Success, Failure, Requirements, PickFailure>): Effect.Effect<Success, Failure | PickFailure, Requirements | Scope.Scope> => {
  const { port, repick, retries = PORT_RETRIES, start } = options;
  const attempt = startOnce(start, port);

  return Option.match(retries > 0 ? repick : Option.none(), {
    onNone: Function.constant(attempt),
    onSome: (pick) => {
      return attempt.pipe(
        Effect.catchIf(failedOnTakenPort, () => {
          return Effect.flatMap(pick, (next) => {
            return retryingTakenPort({
              port: next,
              repick,
              retries: retries - 1,
              start,
            });
          });
        }),
      );
    },
  });
};
