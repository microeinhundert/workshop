import { Array, Effect, Option } from 'effect';

import { loadReleaseConfig } from '#src/features/config/lib/config-loading.ts';
import { partitionedChangesets } from '#src/features/plan/lib/partitioned-changesets.ts';
import { releasePullRequest } from '#src/features/release-pull-request/model/release-pull-request.ts';
import { targetWorkspaces } from '#src/features/workspaces/lib/target-workspaces.ts';
import { Changesets } from '#src/shared/api/changesets.ts';
import { currentRepository } from '#src/shared/api/current-repository.ts';

/**
 * Versions the working tree for the release pull request of the Project whose configuration `--config` names, and
 * returns the pull request to open or update: its branch, title and body. Only the Project's own changesets are applied,
 * through Changesets as a library (never its repository-wide `version`), with every empty changeset, which is deleted;
 * each versioned workspace's `version` script runs after. A Project whose pending changesets name no package has no
 * release pull request, and nothing is written. The plan's refusals come first.
 */
export const versionReleasePullRequest = Effect.fn('versionReleasePullRequest')(function* (configFlag: string) {
  const loaded = yield* loadReleaseConfig(configFlag);
  const repository = yield* currentRepository;

  yield* targetWorkspaces(loaded.file, loaded.config, repository);

  const { root, ...request } = yield* partitionedChangesets(loaded);

  const releasing = Array.some(request.changesets, (changeset) => {
    return Array.isReadonlyArrayNonEmpty(changeset.releases);
  });

  if (!releasing) {
    return Option.none();
  }

  const changesets = yield* Changesets;
  const releases = yield* changesets.version(root, request);

  return Option.some(releasePullRequest(loaded.config.name, request.prerelease, releases));
});
