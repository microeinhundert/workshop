import { Effect, FileSystem, Function, Option, Path } from 'effect';

import type { PolicyId } from '#src/features/hook/model/policy.ts';
import { type Checkout, findCheckout } from '#src/features/session/api/git-checkout.ts';
import { sharedPlace } from '#src/features/session/api/state-entry.ts';

/**
 * The folder of the kit's state in a linked worktree's git dir that holds a mark for each session-start check that ran
 * on the worktree.
 */
export const CHECKED_MARKS = 'session-start-checked';

/**
 * The name of the given Policy's mark among the entries the sessions of a worktree share (`SessionState.claim`).
 */
export const checkedMark = (id: PolicyId) => {
  return `${CHECKED_MARKS}/${id}`;
};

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
 * The git dir of the linked worktree the given folder lies in; none for a folder in a main checkout or in no
 * repository.
 */
export const linkedWorktreeOf = Effect.fnUntraced(function* (cwd: string) {
  const checkout = yield* findCheckout(cwd);

  return yield* linkedGitDir(checkout);
});

/**
 * Whether the given folder lies in a linked worktree that has no mark of the given Policy yet, read from the file
 * system alone, so the gate of a Policy answers it without the session state.
 */
export const unmarkedWorktree = Effect.fnUntraced(function* (cwd: string, id: PolicyId) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const gitDir = yield* linkedWorktreeOf(cwd);

  if (Option.isNone(gitDir)) {
    return false;
  }

  const marked = yield* fileSystem.exists(sharedPlace(path, gitDir.value, checkedMark(id)).entry);

  return !marked;
});
