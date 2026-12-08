import { Option } from 'effect';

import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import type { PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { GitHubRelease } from '#src/shared/model/github-records.ts';
import type { RegistryVersion } from '#src/shared/model/npm-records.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';

/**
 * `@acme/widgets` at 1.3.0 with nothing of its release made: no tag, no GitHub Release, nothing on the registry but
 * the earlier 1.2.0.
 */
export const UNRELEASED: ObservedNpmTarget = {
  kind: 'npm',
  published: ['1.2.0'],
  registry: Option.none(),
  rejected: false,
  releases: [],
  tag: {
    commit: Option.none(),
    name: 'widgets@1.3.0',
  },
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * `@acme/widgets` 1.3.0 staged on the registry from {@link RELEASED_COMMIT}.
 */
export const STAGED: Option.Option<RegistryVersion> = Option.some({
  gitHead: Option.some(RELEASED_COMMIT),
  status: 'staged',
  version: '1.3.0',
});

/**
 * The tag `widgets@1.3.0` on {@link RELEASED_COMMIT}.
 */
export const TAGGED: ObservedNpmTarget['tag'] = {
  commit: Option.some(RELEASED_COMMIT),
  name: 'widgets@1.3.0',
};

/**
 * A draft GitHub Release on `widgets@1.3.0`.
 */
export const DRAFT: GitHubRelease = {
  assets: [
    {
      name: 'acme-widgets-1.3.0.tgz',
    },
  ],
  body: '',
  draft: true,
  id: 1,
  name: 'widgets@1.3.0',
  prerelease: false,
  tag: 'widgets@1.3.0',
};

/**
 * The state of a run on {@link RELEASED_COMMIT} in a repository whose default branch is `main`, with the given npm targets.
 */
export const stateWith = (...targets: readonly ObservedNpmTarget[]): ObservedState => {
  return {
    commit: RELEASED_COMMIT,
    defaultBranch: 'main',
    targets,
  };
};

/**
 * The release of `@acme/widgets` 1.3.0 into `prod` under `latest`, through every step.
 */
export const STAGING: PlannedRelease = {
  commit: RELEASED_COMMIT,
  distTag: 'latest',
  kind: 'npm',
  lane: 'prod',
  prerelease: false,
  steps: ['Build', 'Publish', 'Tag', 'GitHubRelease'],
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * A plan of `widgets` with the given releases and nothing else.
 */
export const planOf = (...releases: readonly PlannedRelease[]): ReleasePlan => {
  return {
    awaitingApproval: [],
    notices: [],
    project: 'widgets',
    releases,
  };
};
