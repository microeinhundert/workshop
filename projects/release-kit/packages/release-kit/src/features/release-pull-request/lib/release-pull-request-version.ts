import { Array, Effect, Option } from 'effect';

import { type LoadedConfig, loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { followOnChangesets } from '#src/features/plan/lib/follow-on-changesets.ts';
import { partitionedChangesets, refuseBumps } from '#src/features/plan/lib/partitioned-changesets.ts';
import { releaseBranch, releasePullRequest } from '#src/features/release-pull-request/model/release-pull-request.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { Changesets, type VersionRequest } from '#src/shared/api/changesets.ts';
import { currentRepository } from '#src/shared/api/current-repository.ts';
import type { PendingChangeset } from '#src/shared/model/changeset.ts';

/**
 * Whether a changeset names a package, so that it versions something.
 */
const namesPackage = (changeset: PendingChangeset) => {
  return Array.isReadonlyArrayNonEmpty(changeset.releases);
};

/**
 * The request to version a Project's release pull request: its own changesets, then the follow-on changesets of its
 * followed releases ({@link followOnChangesets}), whose dependent bumps outside the Project are refused as its own
 * are; with the repository root and whether any changeset of its own names a package.
 */
const requestWithFollowOns = Effect.fn('requestWithFollowOns')(function* (loaded: LoadedConfig) {
  const repository = yield* currentRepository;
  const targets = yield* targetWorkspaces(loaded.file, loaded.config, repository);
  const partitioned = yield* partitionedChangesets(loaded);
  const followOns = yield* followOnChangesets(targets, partitioned.others);

  const request: VersionRequest = {
    changesets: Array.appendAll(partitioned.changesets, followOns),
    prerelease: partitioned.prerelease,
  };

  if (Array.isReadonlyArrayNonEmpty(followOns)) {
    yield* refuseBumps(partitioned, request);
  }

  return {
    handWritten: Array.some(partitioned.changesets, namesPackage),
    request,
    root: partitioned.root,
  };
});

/**
 * Versions the working tree for the release pull request of the Project whose configuration `--config` names, and
 * returns the pull request to open or update: its branch, title and body. Only the Project's own changesets are applied,
 * through Changesets as a library (never its repository-wide `version`), with every empty changeset, which is deleted,
 * and after them the follow-on changesets of its followed releases, kept in memory; each versioned workspace's
 * `version` script runs after. A pull request of follow-on releases alone says so. A Project whose changesets, follow-ons
 * included, name no package has no release pull request, and nothing is written. The plan's refusals come first. With
 * the pull request, the Project's release branch, where one may still be open.
 */
export const versionReleasePullRequest = Effect.fn('versionReleasePullRequest')(function* (configFlag: string) {
  const loaded = yield* loadReleaseConfig(configFlag);
  const { handWritten, request, root } = yield* requestWithFollowOns(loaded);
  const branch = releaseBranch(loaded.config.name);

  if (!Array.some(request.changesets, namesPackage)) {
    return {
      branch,
      pullRequest: Option.none(),
    };
  }

  const changesets = yield* Changesets;
  const releases = yield* changesets.version(root, request);

  const contents = {
    followOnOnly: !handWritten,
    prerelease: request.prerelease,
  };

  return {
    branch,
    pullRequest: Option.some(releasePullRequest(loaded.config.name, contents, releases)),
  };
});
