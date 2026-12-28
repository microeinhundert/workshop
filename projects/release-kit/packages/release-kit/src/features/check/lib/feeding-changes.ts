import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option, type Predicate } from 'effect';

import { isDependencyUpdate, mayUpdateDependencies } from '#src/features/check/model/dependency-updates.ts';
import type { FileChange } from '#src/features/check/model/file-change.ts';
import { changesetFile, isJudgedByContent, isVersioningWrite } from '#src/features/check/model/versioning-writes.ts';
import { Git, type GitPort } from '#src/shared/api/git.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * Which changed files need no changeset, judged by their content.
 */
interface LeavingOut {
  /**
   * Whether a change is left out; one whose texts were not read has none.
   */
  readonly leavesOut: Predicate.Predicate<FileChange>;
  /**
   * Whether the texts of the file at a path are needed to tell.
   */
  readonly readsTexts: Predicate.Predicate<string>;
}

/**
 * A changed file whose texts tell nothing, so they are not read.
 */
const unreadChange = (path: string): FileChange => {
  return {
    after: Option.none(),
    before: Option.none(),
    path,
  };
};

/**
 * A changed file with its text at the given commit and at the checked-out one.
 */
const readChange = (git: GitPort, root: string, base: string) => {
  return Effect.fnUntraced(function* (path: string) {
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
 * Where the changes are counted from: the repository's root, the commit the counting starts at and the files changed
 * since.
 */
interface CountedChanges {
  readonly base: string;
  readonly changed: readonly string[];
  readonly root: string;
}

/**
 * The changed files, relative to the root, without those left out.
 */
const withoutLeftOut = Effect.fnUntraced(function* ({ base, changed, root }: CountedChanges, { leavesOut, readsTexts }: LeavingOut) {
  const git = yield* Git;
  const read = readChange(git, root, base);

  const changes = yield* Effect.forEach(
    changed,
    (path) => {
      if (!readsTexts(path)) {
        return Effect.succeed(unreadChange(path));
      }

      return read(path);
    },
    {
      concurrency: 8,
    },
  );

  return Array.flatMap(changes, (change) => {
    if (leavesOut(change)) {
      return [];
    }

    return [change.path];
  });
});

/**
 * The files, relative to the root, that the checked-out commit changed since where its history meets the given
 * revision (a pull request's base, a release tag), leaving out what versioning wrote, judged by content.
 */
export const changesSince = Effect.fn('changesSince')(function* (root: string, revision: string, workspaces: readonly Workspace[]) {
  const git = yield* Git;
  const base = yield* git.mergeBase(root, revision);
  const changed = yield* git.changedPaths(root, base);

  const names = Array.map(workspaces, (workspace) => {
    return workspace.name;
  });

  const counted: CountedChanges = {
    base,
    changed,
    root,
  };

  return yield* withoutLeftOut(counted, {
    leavesOut: (change) => {
      return isVersioningWrite(change, names);
    },
    readsTexts: isJudgedByContent,
  });
});

/**
 * The repository whose changes are counted, and the revision they are counted from ({@link changesSince}).
 */
interface CountedFrom {
  readonly revision: string;
  readonly root: string;
  readonly workspaces: readonly Workspace[];
}

/**
 * The given changed files without the dependency updates among them, which release nothing by themselves
 * (`isDependencyUpdate`): what a pull request needs a changeset for.
 */
export const withoutDependencyUpdates = Effect.fn('withoutDependencyUpdates')(function* ({ revision, root, workspaces }: CountedFrom, changed: readonly string[]) {
  const git = yield* Git;
  const base = yield* git.mergeBase(root, revision);

  const folders = Array.map(workspaces, (workspace) => {
    return workspace.folder;
  });

  const counted: CountedChanges = {
    base,
    changed,
    root,
  };

  return yield* withoutLeftOut(counted, {
    leavesOut: (change) => {
      return isDependencyUpdate(change, folders);
    },
    readsTexts: (path) => {
      return mayUpdateDependencies(path, folders);
    },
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
