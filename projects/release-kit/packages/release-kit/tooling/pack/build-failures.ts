import { writeUnreportedCause } from '@microeinhundert/kit-foundation';
import { Cause, Console, Effect, Option, Schema } from 'effect';

/**
 * The build of a package that a step needs (`dist/`) could not run or exited with an error. Its message names the
 * package and what the build wrote.
 */
export class BuildFailed extends Schema.TaggedError<
  BuildFailed,
  {
    readonly brand: unique symbol;
  }
>()('BuildFailed', {
  message: Schema.String,
}) {}

/**
 * Whether a failure is a failed build.
 */
const isBuildFailed = Schema.is(BuildFailed);

/**
 * Runs a step with the failure that ends it written to standard error: a failed build as its message alone, which holds
 * the output of the build, where its stack trace would only bury that output; any other cause as Effect prints one
 * (`writeUnreportedCause`). Pass `disableErrorReporting: true` to `runMain`, whose own report prints the cause with its
 * stack.
 */
export const withBuildFailureReport = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.tapCause(program, (cause) => {
    return Option.match(Option.filter(Cause.findErrorOption(cause), isBuildFailed), {
      onNone: () => {
        return writeUnreportedCause(cause);
      },
      onSome: (failure) => {
        return Console.error(failure.message);
      },
    });
  });
};
