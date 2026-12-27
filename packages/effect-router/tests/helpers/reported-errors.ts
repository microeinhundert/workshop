import { Array, type Cause, Effect, ErrorReporter, type Layer, Ref } from 'effect';

/**
 * One error a reporter was told of, with the whole cause it came in.
 */
interface ReportedError {
  readonly cause: Cause.Cause<unknown>;
  readonly error: Error;
}

/**
 * What a program's error reporter was told.
 */
interface ReportedErrors {
  readonly errors: Effect.Effect<readonly ReportedError[]>;
  readonly messages: Effect.Effect<readonly string[]>;
  /**
   * The reporter, for the program that serves the routes.
   */
  readonly reporter: Layer.Layer<never>;
}

/**
 * Makes an error reporter that keeps what it is told, in the order it was told.
 */
export const reportedErrors = Effect.fnUntraced(function* (): Effect.fn.Return<ReportedErrors> {
  const reported = yield* Ref.make<readonly ReportedError[]>([]);
  const services = yield* Effect.context();

  const reporter = ErrorReporter.layer([
    ErrorReporter.make(({ cause, error }) => {
      Effect.runSyncWith(services)(
        Ref.update(
          reported,
          Array.append({
            cause,
            error,
          }),
        ),
      );
    }),
  ]);

  const errors = Ref.get(reported);

  return {
    errors,
    messages: Effect.map(
      errors,
      Array.map(({ error }) => {
        return error.message;
      }),
    ),
    reporter,
  };
});
