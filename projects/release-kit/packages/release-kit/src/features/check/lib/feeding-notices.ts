import { Effect, Option } from 'effect';

import { changesSince } from '#src/features/check/lib/feeding-changes.ts';
import { checkedTarget, uncoveredNotice, uncoveredTargets } from '#src/features/check/model/feeding-coverage.ts';
import { releaseTagPattern } from '#src/features/check/model/release-tag-pattern.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import type { Target } from '#src/features/config/model/release-config.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { Git } from '#src/shared/api/git.ts';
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
const uncoveredSinceRelease = (repository: PlannedRepository, project: string) => {
  return Effect.fnUntraced(function* (target: Target) {
    const git = yield* Git;
    const runner = yield* Runner;
    const tag = yield* git.nearestTag(repository.root, releaseTagPattern(target));

    if (Option.isNone(tag)) {
      return;
    }

    const changed = yield* changesSince(repository.root, tag.value, repository.workspaces);

    const uncovered = uncoveredTargets([checkedTarget(project, repository.workspaces)(target)], {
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
 * The plan's notice for one target; where git cannot be read, a notice saying so instead, since a notice never blocks a
 * release (logging it would write to standard output, where the plan's JSON goes).
 */
const targetNotice = (repository: PlannedRepository, project: string) => {
  const notice = uncoveredSinceRelease(repository, project);

  return (target: Target) => {
    return notice(target).pipe(
      Effect.catchTag('GitCommandFailed', (failure) => {
        return Effect.gen(function* () {
          const runner = yield* Runner;

          yield* runner.notice(`release-kit could not tell whether \`${target.workspace}\` changed since its last release: ${failure.message}`);
        });
      }),
    );
  };
};

/**
 * The plan's notices, never a failure: one for each target of the Project whose feeding workspaces changed since its
 * last release with no pending changeset covering it, so that a direct push to the default branch that ships nothing is
 * noticed without blocking a release. The plan has resolved every target's workspace before.
 */
export const feedingNotices = Effect.fn('feedingNotices')(function* (loaded: LoadedConfig, repository: PlannedRepository) {
  yield* Effect.forEach(loaded.config.targets, targetNotice(repository, loaded.config.name), {
    concurrency: 1,
  });
});
