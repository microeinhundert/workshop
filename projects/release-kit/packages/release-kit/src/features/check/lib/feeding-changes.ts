import { Array, Effect, Option } from 'effect';

import { changesetFile, type FileChange, isJudgedByContent, isVersioningWrite } from '#src/features/check/model/versioning-writes.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { Git, type GitPort } from '#src/shared/api/git.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * A changed file with its text before and after, read only where its content decides whether versioning wrote it.
 */
const changeOf = (git: GitPort, root: string, base: string) => {
  return Effect.fnUntraced(function* (path: string) {
    if (!isJudgedByContent(path)) {
      const change: FileChange = {
        after: Option.none(),
        before: Option.none(),
        path,
      };

      return change;
    }

    const before = yield* git.fileAt(root, base, path);
    const after = yield* git.fileAt(root, 'HEAD', path);

    const change: FileChange = {
      after,
      before,
      path,
    };

    return change;
  });
};

/**
 * The files, relative to the root, that the checked-out commit changed since where its history meets the given
 * revision (a pull request's base, a release tag), leaving out what versioning wrote, judged by content.
 */
export const changesSince = Effect.fn('changesSince')(function* (root: string, revision: string, workspaces: readonly Workspace[]) {
  const git = yield* Git;
  const base = yield* git.mergeBase(root, revision);
  const paths = yield* git.changedPaths(root, base);

  const names = Array.map(workspaces, (workspace) => {
    return workspace.name;
  });

  const changes = yield* Effect.forEach(paths, changeOf(git, root, base), {
    concurrency: 8,
  });

  return Array.flatMap(changes, (change) => {
    if (isVersioningWrite(change, names)) {
      return [];
    }

    return [change.path];
  });
});

/**
 * The changes at hand and what is pending beside them: the changed files, without what versioning wrote, and the
 * pending changesets.
 */
interface ChangesAtHand {
  readonly changed: readonly string[];
  readonly pending: readonly PendingChangeset[];
}

/**
 * Where the changes are counted from: the repository's root, the commit the counting starts at and the files changed
 * since.
 */
interface CountedChanges {
  readonly base: string;
  readonly changed: readonly string[];
  readonly root: string;
}

/**
 * The files one empty changeset was added with, counted from the given commit: those changed up to the commit since
 * that added it; every changed file for one not committed yet, added with the changes at hand; none for one committed
 * before, which an earlier change was added with.
 */
const addedWith = (git: GitPort, counted: CountedChanges) => {
  return Effect.fnUntraced(function* (changeset: PendingChangeset) {
    const file = changesetFile(changeset);
    const added = yield* git.addedWith(counted.root, counted.base, file);

    if (Option.isSome(added)) {
      return added.value;
    }

    const committed = yield* git.fileAt(counted.root, 'HEAD', file);

    if (Option.isSome(committed)) {
      return [];
    }

    return counted.changed;
  });
};

/**
 * The files the pending empty changesets were added with since where the checked-out commit's history meets the given
 * revision, which they say release nothing: an empty changeset covers the changes it came with, never a later one.
 */
export const releasingNothingSince = Effect.fn('releasingNothingSince')(function* (root: string, revision: string, changes: ChangesAtHand) {
  const git = yield* Git;
  const base = yield* git.mergeBase(root, revision);

  const empty = Array.filter(changes.pending, (changeset) => {
    return !Array.isReadonlyArrayNonEmpty(changeset.releases);
  });

  const files = yield* Effect.forEach(
    empty,
    addedWith(git, {
      base,
      changed: changes.changed,
      root,
    }),
    {
      concurrency: 1,
    },
  );

  return Array.dedupe(Array.flatten(files));
});
