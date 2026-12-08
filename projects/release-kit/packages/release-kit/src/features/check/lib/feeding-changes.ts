import { Array, Effect, Option } from 'effect';

import { type FileChange, isJudgedByContent, isVersioningWrite } from '#src/features/check/model/versioning-writes.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { changedPaths, fileAt, mergeBase } from '#src/shared/api/git-history.ts';

/**
 * A changed file with its text before and after, read only where its content decides whether versioning wrote it.
 */
const changeOf = (root: string, base: string) => {
  return Effect.fnUntraced(function* (path: string) {
    if (!isJudgedByContent(path)) {
      const change: FileChange = {
        after: Option.none(),
        before: Option.none(),
        path,
      };

      return change;
    }

    const before = yield* fileAt(root, base, path);
    const after = yield* fileAt(root, 'HEAD', path);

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
  const base = yield* mergeBase(root, revision);
  const paths = yield* changedPaths(root, base);

  const names = Array.map(workspaces, (workspace) => {
    return workspace.name;
  });

  const changes = yield* Effect.forEach(paths, changeOf(root, base), {
    concurrency: 8,
  });

  return Array.flatMap(changes, (change) => {
    if (isVersioningWrite(change, names)) {
      return [];
    }

    return [change.path];
  });
});
