import { Array, Effect, Option } from 'effect';

import { changesSince, releasingNothingSince } from '#src/features/check/lib/feeding-changes.ts';
import { checkedTarget, uncoveredNotice, uncoveredTargets } from '#src/features/check/model/feeding-coverage.ts';
import type { LoadedConfig } from '#src/features/config/lib/config-loading.ts';
import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { followedTargets } from '#src/features/plan/model/follow-on.ts';
import { releaseTagPattern } from '#src/features/plan/model/release-tag.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { feedingWorkspaces, owningWorkspace } from '#src/features/workspaces/model/workspace-graph.ts';
import { Git } from '#src/shared/api/git.ts';
import { Runner } from '#src/shared/api/runner.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * The repository a Project's plan reads: the other Projects' configurations, its root, its workspaces and every
 * pending changeset.
 */
interface PlannedRepository {
  readonly others: readonly ReleaseConfig[];
  readonly pending: readonly PendingChangeset[];
  readonly root: string;
  readonly workspaces: readonly Workspace[];
}

/**
 * The names of the workspaces feeding the targets a target follows that were tagged since its last release tag: a
 * follow-on release of it covers their changes, which then need no changeset of its own.
 */
const followedSince = (repository: PlannedRepository, target: Target) => {
  return Effect.fnUntraced(function* (tag: string) {
    const git = yield* Git;

    const released = yield* Effect.filter(
      followedTargets(target, repository.others),
      (followed) => {
        return Effect.map(git.tagsSince(releaseTagPattern(followed), tag), Array.isReadonlyArrayNonEmpty);
      },
      {
        concurrency: 1,
      },
    );

    return Array.flatMap(released, (followed) => {
      return Array.map(feedingWorkspaces(repository.workspaces, followed), (workspace) => {
        return workspace.name;
      });
    });
  });
};

/**
 * The files changed since a target's last release tag that no follow-on release of it covers ({@link followedSince}).
 */
const changedSince = (repository: PlannedRepository, target: Target) => {
  return Effect.fnUntraced(function* (tag: string) {
    const changed = yield* changesSince(repository.root, tag, repository.workspaces);
    const covered = yield* followedSince(repository, target)(tag);

    return Array.filter(changed, (file) => {
      return !Option.exists(owningWorkspace(repository.workspaces, file), (owner) => {
        return Array.contains(covered, owner.name);
      });
    });
  });
};

/**
 * Writes a notice for one target whose feeding workspaces changed since its last release tag (the newest one reachable
 * that its tag template matches) with no pending changeset or follow-on release covering it; nothing for a target
 * never released.
 */
const uncoveredSinceRelease = (repository: PlannedRepository, project: string) => {
  return Effect.fnUntraced(function* (target: Target) {
    const git = yield* Git;
    const runner = yield* Runner;
    const tag = yield* git.nearestTag(repository.root, releaseTagPattern(target));

    if (Option.isNone(tag)) {
      return;
    }

    const changed = yield* changedSince(repository, target)(tag.value);

    const releasingNothing = yield* releasingNothingSince(repository.root, tag.value, {
      changed,
      pending: repository.pending,
    });

    const uncovered = uncoveredTargets([checkedTarget(project, repository.workspaces)(target)], {
      changed,
      pending: repository.pending,
      releasingNothing,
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
 * last release with no pending changeset covering it, nor a follow-on release (a target it follows tagged since), so that a direct push to the default branch that ships nothing is
 * noticed without blocking a release. The plan has resolved every target's workspace before.
 */
export const feedingNotices = Effect.fn('feedingNotices')(function* (loaded: LoadedConfig, repository: PlannedRepository) {
  yield* Effect.forEach(loaded.config.targets, targetNotice(repository, loaded.config.name), {
    concurrency: 1,
  });
});
