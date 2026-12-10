import { writeUnreportedCause } from '@microeinhundert/kit-foundation';
import { Cause, Console, Effect, Option, Schema } from 'effect';

/**
 * A workspace package the build bundles into the kit is not among the repository's workspaces, so the hashes of what
 * the bundle was built from would leave its sources out. Its message names the package.
 */
export class BundledWorkspaceMissing extends Schema.TaggedError<
  BundledWorkspaceMissing,
  {
    readonly brand: unique symbol;
  }
>()('BundledWorkspaceMissing', {
  message: Schema.String,
}) {}

/**
 * A step of the build failed: `vp pack` exited with an error, or could not run. Its message names the step and what it
 * printed.
 */
export class PackFailed extends Schema.TaggedError<
  PackFailed,
  {
    readonly brand: unique symbol;
  }
>()('PackFailed', {
  message: Schema.String,
}) {}

/**
 * Whether a failure is a failed build step.
 */
const isPackFailed = Schema.is(PackFailed);

/**
 * Runs a build step with the failure that ends it written to standard error: a failed step as its message alone, since
 * the message names what `vp pack` or a parent build already printed, and a stack trace of the failure would only bury
 * that report (twice, where the build runs another build and quotes its output); any other cause as Effect prints one
 * (`writeUnreportedCause`). Pass `disableErrorReporting: true` to `runMain`, whose own report prints the cause with its
 * stack.
 */
export const withBuildFailureReport = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.tapCause(program, (cause) => {
    const failed = Option.filter(Cause.findErrorOption(cause), isPackFailed);

    return Option.match(failed, {
      onNone: () => {
        return writeUnreportedCause(cause);
      },
      onSome: (failure) => {
        return Console.error(failure.message);
      },
    });
  });
};
