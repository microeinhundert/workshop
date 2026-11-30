import type { ProcessSignalled } from '@studio/effect-kit';
import { Duration, Effect, Function, Option, type PlatformError, String } from 'effect';

import { causeProblem } from '#src/features/hook/model/cause-problem.ts';
import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import { paragraphs } from '#src/features/hook/model/verdict.ts';
import type { PackageManagerFailure } from '#src/features/package-manager/model/package-manager-failures.ts';
import { findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * The ways a session-start check can fail that it reports as a reason: a file or command that could not be read or
 * run, a command a signal ended, and a project whose package manager the kit cannot name.
 */
export type SessionCheckFailure = PackageManagerFailure | PlatformError.PlatformError | ProcessSignalled;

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
 * A session-start check, as {@link sessionStartRule} runs it:
 *
 * - `check`: the contexts for the checkout at `root`, one per problem, none for a healthy one.
 * - `unchecked`: the context when the check could not finish, with the reason.
 */
export interface SessionStartCheck<Requirements> {
  readonly check: (root: string) => Effect.Effect<readonly string[], SessionCheckFailure, Requirements>;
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
 * The `run` of a session-start Policy: finds the checkout the session works in and runs the check on it under
 * `deadline`; every problem it finds becomes context, which Claude Code adds to the session. A check that cannot
 * finish (a command missing, a command a signal ended, a defect, the deadline) never stops the session: its context
 * says why instead. At the deadline the check is interrupted, which waits for any command it started to be killed.
 */
export const sessionStartRule = <Requirements>({ check, unchecked }: SessionStartCheck<Requirements>, deadline: Duration.Duration) => {
  return Effect.fn('sessionStartRule')(function* (input: HookInput) {
    const root = yield* sessionCheckoutRoot(input);

    const contexts = yield* check(root).pipe(
      Effect.timeout(deadline),
      Effect.catchTags({
        PackageManagerConflict: (cause) => {
          return Effect.succeed([unchecked(root, cause.message)]);
        },
        PackageManagerUnsupported: (cause) => {
          return Effect.succeed([unchecked(root, cause.message)]);
        },
        PlatformError: (cause) => {
          return Effect.succeed([unchecked(root, cause.message)]);
        },
        ProcessSignalled: (cause) => {
          return Effect.succeed([unchecked(root, signalledReason(cause))]);
        },
        TimeoutError: () => {
          return Effect.succeed([unchecked(root, `the check took longer than ${Duration.format(deadline)}`)]);
        },
      }),
      Effect.catchDefect((defect) => {
        return Effect.succeed([unchecked(root, `the check crashed: ${causeProblem(defect)}`)]);
      }),
    );

    return sessionStartDecision(contexts);
  });
};
