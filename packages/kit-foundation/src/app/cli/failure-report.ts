import { Cause, Console, Effect, Layer, Option, Predicate, References, Runtime } from 'effect';

/**
 * Every log written on standard error, for an entry point whose standard output holds an answer alone. Merged into its
 * layer with `Layer.provideMerge`, it holds while that layer is built and while the program runs.
 */
export const LOGS_ON_STANDARD_ERROR = Layer.succeed(References.LogToStderr, true);

/**
 * Whether a cause ended in something other than an interruption.
 */
const isNotInterruptionOnly = Predicate.not(Cause.hasInterruptsOnly);

/**
 * Whether nothing has reported the cause's error yet: `Command.run` marks the failures it printed itself (one with a
 * `CliError.userMessage`, the help) with `Runtime.errorReported`; a defect or any other failure is unmarked.
 */
const isUnreported = (cause: Cause.Cause<unknown>) => {
  return cause.pipe(Cause.squash, Runtime.getErrorReported);
};

/**
 * Whether a cause ended the program in a failure or defect that nothing has reported yet.
 */
export const isUnreportedFailure = Predicate.and(isNotInterruptionOnly, isUnreported);

/**
 * Writes a cause to standard error as Effect prints one.
 */
const writeCause = (cause: Cause.Cause<unknown>) => {
  return Console.error(Cause.pretty(cause));
};

/**
 * Writes a cause that ended the program and that nothing has reported yet to standard error, as Effect prints a cause;
 * nothing for an interruption or a failure the command line printed.
 */
export const writeUnreportedCause = (cause: Cause.Cause<unknown>) => {
  if (!isUnreportedFailure(cause)) {
    return Effect.void;
  }

  return writeCause(cause);
};

/**
 * Runs the program with a defect, or a failure the command line did not print, written to standard error, so that no
 * run ends with a failing code in silence. Pass `disableErrorReporting: true` to `runMain`, whose own report is a log
 * line on standard output, where a kit's answer goes.
 */
export const withFailureReport = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.tapCause(program, writeUnreportedCause);
};

/**
 * Makes a step's runner: it runs a program with the failure that ends it written to standard error, a failure the
 * predicate holds for as its message alone (the message names what the step already printed, and a stack trace of the
 * failure would only bury that report), any other cause as Effect prints one ({@link writeUnreportedCause}). Pass
 * `disableErrorReporting: true` to `runMain`, whose own report prints the cause with its stack.
 */
export const withMessageReport = (
  isKnown: Predicate.Refinement<
    unknown,
    {
      readonly message: string;
    }
  >,
) => {
  return <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.tapCause(program, (cause) => {
      return Option.match(Option.filter(Cause.findErrorOption(cause), isKnown), {
        onNone: () => {
          return writeUnreportedCause(cause);
        },
        onSome: (failure) => {
          return Console.error(failure.message);
        },
      });
    });
  };
};

/**
 * Builds the entry point's layer with the cause of a failed build (a `Config` read, a service's `make`) written to
 * standard error as Effect prints a cause. `effecttsgo/strict-effect-provide` keeps {@link withFailureReport} inside
 * the provide, so the layer is built outside it, and its program never starts when the build fails; `runMain` with
 * `disableErrorReporting: true` reports nothing itself.
 */
export const withLayerFailureReport = <Services, Failure, Requirements>(layer: Layer.Layer<Services, Failure, Requirements>) => {
  return Layer.tapCause(layer, (cause) => {
    if (Cause.hasInterruptsOnly(cause)) {
      return Effect.void;
    }

    return writeCause(cause);
  });
};
