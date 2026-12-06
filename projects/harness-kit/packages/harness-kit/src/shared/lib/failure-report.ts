import { causeProblem } from '@microeinhundert/kit-foundation';
import { Cause, Console, Effect, Option, pipe, Predicate, References, Runtime } from 'effect';
import { CliError } from 'effect/cli';

import { loadChunk } from '#src/shared/lib/bundle-chunk.ts';
import type { UserFailure } from '#src/shared/lib/user-message-report.ts';

/**
 * Whether a cause ended in something other than an interruption.
 */
const isNotInterruptionOnly = Predicate.not(Cause.hasInterruptsOnly);

/**
 * Whether nothing has reported the cause's error yet: `Command.run` marks the errors it printed itself (a refusal's
 * message, the help) with `Runtime.errorReported`; a defect or any other failure is unmarked.
 */
const isUnreported = (cause: Cause.Cause<unknown>) => {
  return cause.pipe(Cause.squash, Runtime.getErrorReported);
};

/**
 * Whether a cause ended the program in a failure or defect that nothing has reported yet.
 */
const isUnreportedFailure = Predicate.and(isNotInterruptionOnly, isUnreported);

/**
 * The user message the failure (not a defect) of a cause carries through `CliError.userMessage`, with the failure, if it has one.
 */
const causeUserFailure = (cause: Cause.Cause<unknown>): Option.Option<UserFailure> => {
  return pipe(
    Cause.findErrorOption(cause),
    Option.filter(Predicate.isObjectKeyword),
    Option.flatMap((failure) => {
      return Option.map(Option.fromUndefinedOr(CliError.getUserMessage(failure)), (message): UserFailure => {
        return {
          failure,
          message,
        };
      });
    }),
  );
};

/**
 * Writes a failure's user message as it is, followed by why its report could not write it (the defect, as
 * `causeProblem` names it), so that a hook that blocks never does so in silence, also where the report's chunk is
 * missing from the install.
 */
const plainReport = (userFailure: UserFailure, reason: string) => {
  return Console.error(`${userFailure.message}\n\nharness-kit could not load its failure report, so the message above stands unformatted: ${reason}`);
};

/**
 * Writes a failure with a user message as `Command.run` writes it, for a program that answered without the command
 * line, such as a hook call (`src/app/cli/harness-kit-program.ts`). The writer is loaded on demand, since a hook call
 * that is let through never needs it; where it cannot load or write, the message is written as it is
 * ({@link plainReport}).
 */
const reportUserFailure = Effect.fnUntraced(
  function* (userFailure: UserFailure) {
    const report = yield* loadChunk(() => {
      return import('#src/shared/lib/user-message-report.ts');
    });

    yield* report.reportUserFailure(userFailure);
  },
  (effect, userFailure) => {
    return Effect.catchDefect(effect, (defect) => {
      return plainReport(userFailure, causeProblem(defect));
    });
  },
);

/**
 * Writes a cause that ended the program and that nothing has reported yet to standard error: a failure with a user
 * message as the command line writes it, else the cause that `Runtime.makeRunMain` would log to standard output. A
 * hook's report is what the agent reads to fix the call, so it keeps the whole cause, unlike a log line, which names
 * only its event.
 */
const reportFailure = (cause: Cause.Cause<unknown>) => {
  if (!isUnreportedFailure(cause)) {
    return Effect.void;
  }

  return Option.match(causeUserFailure(cause), {
    onNone: () => {
      return cause.pipe(Cause.pretty, Console.error);
    },
    onSome: reportUserFailure,
  });
};

/**
 * Runs the program with the defect or failure that ends it written to standard error, where Claude Code shows a
 * blocking hook's output to the agent, unless the command line printed it already; its logs go there too, keeping
 * standard output for the hook's answer. Pass `disableErrorReporting: true` to `runMain`, whose own report is a log
 * line on standard output, which Claude Code does not show for a hook that blocks.
 */
export const withFailureReport = <Value, Failure, Requirements>(program: Effect.Effect<Value, Failure, Requirements>) => {
  return program.pipe(Effect.tapCause(reportFailure), Effect.provideService(References.LogToStderr, true));
};
