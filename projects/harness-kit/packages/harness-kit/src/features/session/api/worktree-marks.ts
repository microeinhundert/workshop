import { Effect, FileSystem, Function, Option, Path } from 'effect';

import type { RuleGate } from '#src/features/config/lib/built-in-constructor.ts';
import { type HookInput, HookInputSchema } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { type Checkout, findCheckout } from '#src/features/session/api/git-checkout.ts';

/**
 * The folder of a linked worktree's git dir that holds a mark for each session-start check that ran on the worktree.
 */
const CHECKED_MARKS = 'harness-kit/session-start-checked';

/**
 * The git dir of the checkout when it is a linked worktree, one whose git dir names the repository's common git dir
 * (`commondir`); none for a main checkout and outside a repository.
 */
export const linkedGitDir = Effect.fnUntraced(function* (checkout: Option.Option<Checkout>) {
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
 * The folder of a linked worktree's git dir, given its git dir, that holds the marks of the checks run on it, and the
 * path of the given Policy's mark in it.
 */
export const checkedMark = (path: Path.Path, gitDir: string, id: PolicyId) => {
  const folder = path.join(gitDir, CHECKED_MARKS);

  return {
    file: path.join(folder, id),
    folder,
  };
};

/**
 * Whether a tool call comes from a linked worktree that has no mark of the given Policy yet.
 */
const unmarkedWorktree = Effect.fnUntraced(function* (cwd: string, id: PolicyId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const checkout = yield* findCheckout(cwd);
  const gitDir = yield* linkedGitDir(checkout);

  if (Option.isNone(gitDir)) {
    return false;
  }

  const marked = yield* fileSystem.exists(checkedMark(path, gitDir.value, id).file);

  return !marked;
});

/**
 * Whether the given Policy's worktree check has anything to do for a call: always at a session start, and on a tool
 * call only from a linked worktree that has no mark of the Policy yet. It reads a few files and loads nothing, so the
 * rule's module loads for neither a call from a main checkout nor one from a worktree already checked. A read that
 * fails or dies admits the call, whose rule recovers from it and logs it (`worktreeFirstCallRule`).
 */
export const worktreeCheckPending = (id: PolicyId): RuleGate => {
  return (input: HookInput) => {
    if (HookInputSchema.isAnyOf(['SessionStart'])(input)) {
      return Effect.succeed(true);
    }

    return unmarkedWorktree(input.cwd, id).pipe(Effect.orElseSucceed(Function.constTrue), Effect.catchDefect(Function.constant(Effect.succeed(true))));
  };
};
