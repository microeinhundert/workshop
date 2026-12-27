import { Array, Effect, Function, Option, Path, Predicate } from 'effect';

import { type CheckedOutVersion, checkOutFix, workspaceFolder } from '#src/features/attach/lib/checked-out-version.ts';
import { AttachRefused } from '#src/features/attach/model/attach-failures.ts';
import { shortCommit } from '#src/features/attach/model/attach-report.ts';
import { strayChanges } from '#src/features/attach/model/stray-changes.ts';
import { withVersion } from '#src/features/config/model/release-files.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { Git, type WorkingTree } from '#src/shared/api/git.ts';

/**
 * How many changed files a refusal names.
 */
const SHOWN_CHANGES = 5;

/**
 * The checkout, which must be on the commit a version's tag is on, so that what is built in it is that version.
 */
export const releasedCheckout = Effect.fn('releasedCheckout')(function* ({ root }: CheckedOutVersion, { tag }: ObservedFilesVersion) {
  const git = yield* Git;
  const tree = yield* git.workingTree(root);

  if (!Option.contains(tag.commit, tree.commit)) {
    return yield* AttachRefused.make({
      fix: checkOutFix(tag.name),
      message: `This checkout is on ${shortCommit(tree.commit)}, but ${tag.name} is on ${Option.match(tag.commit, {
        onNone: Function.constant('no commit'),
        onSome: shortCommit,
      })}, so what is built here is not what was released.`,
    });
  }

  return tree;
});

/**
 * The paths a person's files are made of, from the repository's root, which git's own paths start at too, since GitHub
 * runs the release workflow from there: what a build writes there is no change of the source.
 */
const builtPaths = Effect.fnUntraced(function* (checkedOut: CheckedOutVersion) {
  const path = yield* Path.Path;
  const folder = yield* workspaceFolder(checkedOut);

  return Array.flatMap(checkedOut.target.files, ({ builder, file, pack }) => {
    if (builder !== 'person') {
      return [];
    }

    return Array.map(pack ?? Array.fromNullishOr(file), (entry) => {
      // `resolve` also takes off the slash that may end a folder's path.
      return path.relative(checkedOut.root, path.resolve(folder, withVersion(entry, checkedOut.version)));
    });
  });
});

/**
 * Refuses a checkout with changed or untracked files beside a person's files themselves ({@link builtPaths}): they may
 * have gone into the build, and nobody else has them. Files git ignores are not looked at.
 */
export const unchangedCheckout = Effect.fn('unchangedCheckout')(function* (checkedOut: CheckedOutVersion, { changed }: WorkingTree) {
  const built = yield* builtPaths(checkedOut);
  const stray = strayChanges(changed, built);

  if (Array.isReadonlyArrayEmpty(stray)) {
    return;
  }

  const others = stray.length - SHOWN_CHANGES;
  const shown = Array.join(Array.take(stray, SHOWN_CHANGES), ', ');

  return yield* AttachRefused.make({
    fix: 'Undo the changes and remove the untracked files, or have git ignore what a build writes in the next version, then build again and run the command again. A fresh checkout of the tag (`git worktree add`) has none.',
    message: `The checkout differs from the released commit, so what is built in it may too: ${others > 0 ? `${shown} and ${others} more` : shown} ${Predicate.isTupleOf(stray, 1) ? 'is' : 'are'} changed or untracked.`,
  });
});
