import { Array, Effect, Option } from 'effect';

import { checkedTargets } from '#src/features/check/lib/checked-targets.ts';
import { changesSince } from '#src/features/check/lib/feeding-changes.ts';
import { type CheckedTarget, uncoveredNotice, uncoveredTargets } from '#src/features/check/model/feeding-coverage.ts';
import { releaseTagPattern } from '#src/features/check/model/release-tag-pattern.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import type { Target } from '#src/features/config/model/release-config.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { nearestTag } from '#src/shared/api/git-history.ts';
import { Runner } from '#src/shared/api/runner.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * The repository a Project's plan reads: its root, its workspaces and every pending changeset.
 */
interface PlannedRepository {
  readonly pending: readonly PendingChangeset[];
  readonly root: string;
  readonly workspaces: readonly Workspace[];
}

/**
 * Writes a notice for one target whose feeding workspaces changed since its last release tag (the newest one reachable
 * that its tag template matches) with no pending changeset covering it; nothing for a target never released.
 */
const targetNotice = (repository: PlannedRepository) => {
  return Effect.fnUntraced(function* ([target, checked]: readonly [Target, CheckedTarget]) {
    const runner = yield* Runner;
    const tag = yield* nearestTag(repository.root, releaseTagPattern(target));

    if (Option.isNone(tag)) {
      return;
    }

    const changed = yield* changesSince(repository.root, tag.value, repository.workspaces);

    const uncovered = uncoveredTargets([checked], {
      changed,
      pending: repository.pending,
      workspaces: repository.workspaces,
    });

    yield* Effect.forEach(
      uncovered,
      (found) => {
        return runner.notice(uncoveredNotice(found, tag.value));
      },
      {
        concurrency: 1,
      },
    );
  });
};

/**
 * The plan's notices, never a failure: one for each target of the Project whose feeding workspaces changed since its
 * last release with no pending changeset covering it, so that a direct push to the default branch that ships nothing is
 * noticed without blocking a release.
 */
export const feedingNotices = Effect.fn('feedingNotices')(function* (loaded: LoadedConfig, repository: PlannedRepository) {
  const targets = yield* checkedTargets(repository.workspaces)(loaded);

  yield* Effect.forEach(Array.zip(loaded.config.targets, targets), targetNotice(repository), {
    concurrency: 1,
  });
});
