import type { ProcessSignalled } from '@microeinhundert/effect-kit';
import { causeProblem } from '@microeinhundert/kit-foundation';
import { Duration, Effect, Function, Option, type PlatformError, Result, String } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { paragraphs } from '#src/features/hook/model/verdict.ts';
import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';
import type { StateEntryRefused } from '#src/features/session/model/session-failures.ts';
import { shownLines } from '#src/shared/model/printed-text.ts';

/**
 * The ways a session-start check can fail that it reports as a reason: a file or command that could not be read or
 * run, a command a signal ended, a project whose package manager the kit cannot name, and a folder of the kit's state
 * it may not use.
 */
type SessionCheckFailure = PackageManagerFailure | PlatformError.PlatformError | ProcessSignalled | StateEntryRefused;

/**
 * The checkout the session works in: the root of the git working copy the payload's `cwd` lies in (the worktree
 * itself for an agent in a linked worktree, not the checkout `CLAUDE_PROJECT_DIR` names), or that `cwd` itself when it
 * is inside no working copy.
 */
export const sessionCheckoutRoot = Effect.fn('sessionCheckoutRoot')(function* (input: HookInput) {
  const checkout = yield* findCheckout(input.cwd);

  return Option.match(checkout, {
    onNone: Function.constant(input.cwd),
    onSome: (found) => {
      return found.root;
    },
  });
});

/**
 * The reason a check could not finish when a signal ended one of its commands: the signal and what the command printed
 * before it, if anything.
 */
const signalledReason = (cause: ProcessSignalled) => {
  const printed = String.trim(String.concat(cause.stdout, cause.stderr));
  const stopped = `a command was stopped by ${cause.signal} before it finished`;

  if (String.isEmpty(printed)) {
    return stopped;
  }

  return `${stopped}: ${printed}`;
};

/**
 * A session-start check, as {@link sessionStartRule} runs it.
 */
export interface SessionStartCheck<Requirements> {
  /**
   * The contexts for the checkout at `root`, one per problem, none for a healthy one.
   */
  readonly check: (root: string) => Effect.Effect<readonly string[], SessionCheckFailure, Requirements>;
  /**
   * The context when the check could not finish, with the reason.
   */
  readonly unchecked: (root: string, reason: string) => string;
}

/**
 * The Decision for the contexts of a session-start check: a `Context` with all of them as paragraphs, or `Allow` when
 * there are none.
 */
export const sessionStartDecision = (contexts: readonly string[]) => {
  return Option.match(paragraphs(contexts), {
    onNone: () => {
      return DecisionSchema.cases.Allow.make({});
    },
    onSome: (text) => {
      return DecisionSchema.cases.Context.make({
        text,
      });
    },
  });
};

/**
 * Runs a check under `deadline`: its value, or the reason it could not finish (a file or command that could not be read
 * or run, a command a signal ended, a project whose package manager the kit cannot name, a folder of the kit's state
 * it may not use, a defect, the deadline), so
 * the caller can say why instead of failing. At the deadline the check is interrupted, which waits for any command it
 * started to be killed.
 */
export const checkWithin = <Value, Requirements>(check: Effect.Effect<Value, SessionCheckFailure, Requirements>, deadline: Duration.Duration) => {
  return check.pipe(
    Effect.timeout(deadline),
    Effect.map(Result.succeed),
    Effect.catchTags({
      PackageManagerConflict: (cause) => {
        return Effect.succeed(Result.fail(cause.message));
      },
      PackageManagerUnsupported: (cause) => {
        return Effect.succeed(Result.fail(cause.message));
      },
      PlatformError: (cause) => {
        return Effect.succeed(Result.fail(cause.message));
      },
      ProcessSignalled: (cause) => {
        return cause.pipe(signalledReason, Result.fail, Effect.succeed);
      },
      StateEntryRefused: (cause) => {
        return Effect.succeed(Result.fail(cause.message));
      },
      TimeoutError: () => {
        return Effect.succeed(Result.fail(`the check took longer than ${Duration.format(deadline)}`));
      },
    }),
    Effect.catchDefect((defect) => {
      return Effect.succeed(Result.fail(`the check crashed: ${causeProblem(defect)}`));
    }),
    Effect.map(Result.mapError(shownLines)),
  );
};

/**
 * The `run` of a session-start Policy: finds the checkout the session works in and runs the check on it under
 * `deadline` ({@link checkWithin}); every problem it finds becomes context, which Claude Code adds to the session. A
 * check that cannot finish never stops the session: its context says why instead.
 */
export const sessionStartRule = <Requirements>({ check, unchecked }: SessionStartCheck<Requirements>, deadline: Duration.Duration) => {
  return Effect.fn('sessionStartRule')(function* (input: HookInput) {
    const root = yield* sessionCheckoutRoot(input);

    const checked = yield* checkWithin(check(root), deadline);

    const contexts = Result.getOrElse(checked, (reason) => {
      return [unchecked(root, reason)];
    });

    return sessionStartDecision(contexts);
  });
};
