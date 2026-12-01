import { type Duration, Effect, FileSystem, Function, Option, Path } from 'effect';

import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { DecisionSchema } from '#src/features/hook/model/decision.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { type Checkout, findCheckout } from '#src/features/session/api/git-checkout.ts';
import { type SessionStartCheck, sessionStartRule } from '#src/features/session/lib/session-start-check.ts';

/**
 * The folder of a linked worktree's git dir that holds a mark for each session-start check that ran on the worktree.
 */
const CHECKED_MARKS = 'harness-kit/session-start-checked';

/**
 * The git dir of the checkout when it is a linked worktree, one whose git dir names the repository's common git dir
 * (`commondir`); none for a main checkout and outside a repository.
 */
const linkedGitDir = Effect.fnUntraced(function* (checkout: Option.Option<Checkout>) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  if (Option.isNone(checkout)) {
    return Option.none<string>();
  }

  const { gitDir } = checkout.value;
  const linked = yield* fileSystem.exists(path.join(gitDir, 'commondir'));

  return Option.liftPredicate(gitDir, Function.constant(linked));
});

/**
 * Marks the given Policy's check as run on the linked worktree the checkout is, by creating its mark in the worktree's
 * git dir exclusively, so of two calls at once only one makes it: true when this call made the mark; false when it was
 * there already, when it cannot be made, and for a checkout that is no linked worktree.
 */
const markChecked = Effect.fnUntraced(function* (checkout: Option.Option<Checkout>, id: PolicyId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const gitDir = yield* linkedGitDir(checkout);

  if (Option.isNone(gitDir)) {
    return false;
  }

  const marks = path.join(gitDir.value, CHECKED_MARKS);

  return yield* fileSystem
    .makeDirectory(marks, {
      recursive: true,
    })
    .pipe(
      Effect.andThen(
        fileSystem.writeFileString(path.join(marks, id), '', {
          flag: 'wx',
        }),
      ),
      Effect.as(true),
      Effect.orElseSucceed(Function.constFalse),
    );
});

/**
 * The `run` of a session-start check that also reaches an agent working in a linked git worktree, which gets no
 * `SessionStart` of its own: at a session start it runs as {@link sessionStartRule} does, and on a tool call it runs
 * only for the first call from a linked worktree, adding what it finds to that call's context. A mark per Policy in the
 * worktree's git dir (`harness-kit/session-start-checked/<id>`, written by both) keeps it to once per worktree; a call
 * from a main checkout, which its session start checked, or from outside a repository is allowed at once.
 */
export const worktreeFirstCallRule = <Requirements>(check: SessionStartCheck<Requirements>, deadline: Duration.Duration, id: PolicyId) => {
  const atStart = sessionStartRule(check, deadline);

  return Effect.fn('worktreeFirstCallRule')(function* (input: HookInput) {
    const checkout = yield* findCheckout(input.cwd);
    const first = yield* markChecked(checkout, id);

    if (first || HookInputSchema.isAnyOf(['SessionStart'])(input)) {
      return yield* atStart(input);
    }

    return DecisionSchema.cases.Allow.make({});
  });
};
