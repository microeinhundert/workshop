import { Array, Effect, Predicate } from 'effect';
import { CliError } from 'effect/cli';

import { Runner } from '#src/shared/api/runner.ts';

/**
 * The failures that stop for good: a rerun meets them again, only a new version or a person's decision clears them.
 */
const FINAL_FAILURES: readonly string[] = ['ReleaseConflict', 'TagConflict', 'VersionConflict'];

/**
 * The title of a failure's annotation: transient failures were retried inside the step and come out as actionable
 * ones, so a failure here either stops for good or needs a person to act and rerun.
 */
const titleOf = (final: boolean) => {
  if (final) {
    return 'release-kit: stopped for good';
  }

  return 'release-kit: action needed';
};

/**
 * Annotates the workflow run with an error under a title.
 */
const annotateError = Effect.fnUntraced(function* (title: string, message: string) {
  const runner = yield* Runner;

  yield* runner.annotate({
    level: 'error',
    message,
    title,
  });
});

/**
 * Runs the program with a failure that prints itself annotated on the workflow run with the same text, its title
 * saying whether a person acts and reruns (`action needed`) or the release stops for good (`stopped for good`). The
 * failure itself goes on as it was, for `Command.run` to print.
 */
export const withFailureAnnotation = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return Effect.tapError(program, (failure) => {
    // What the command line prints for the failure, its message then its `Fix:` line; a failure without one prints no
    // message of its own and is not annotated.
    if (!Predicate.hasProperty(failure, CliError.userMessage) || !Predicate.isString(failure[CliError.userMessage])) {
      return Effect.void;
    }

    const final = Array.some(FINAL_FAILURES, (tag) => {
      return Predicate.isTagged(failure, tag);
    });

    return annotateError(titleOf(final), failure[CliError.userMessage]);
  });
};
