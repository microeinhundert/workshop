import { Option } from 'effect';

import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import type { LaneRelease, PlannedRelease, ReleasePlan } from '#src/features/plan/model/release-plan.ts';
import type { Deployment, GitHubRelease } from '#src/shared/model/github-records.ts';
import type { RegistryVersion } from '#src/shared/model/npm-records.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';

/**
 * `@acme/widgets` at 1.3.0 with nothing of its release made: no tag,
 * no GitHub Release, nothing on the registry but the earlier 1.2.0.
 */
export const UNRELEASED: ObservedNpmTarget = {
  deployment: Option.none(),
  deployments: [],
  distTags: {},
  earlier: [],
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
 * `@acme/widgets` 1.3.0 staged on the registry, which records its tarball's `shasum` and not its commit.
 */
export const STAGED: Option.Option<RegistryVersion> = Option.some({
  gitHead: Option.none(),
  shasum: Option.some('sha1-widgets'),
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
  assets: [attachedAsset(1, 'acme-widgets-1.3.0.tgz')],
  body: '',
  draft: true,
  id: 1,
  name: 'widgets@1.3.0',
  prerelease: false,
  tag: 'widgets@1.3.0',
};

/**
 * The state of a run on {@link RELEASED_COMMIT} in a repository
 * whose default branch is `main`, with the given npm targets.
 */
export const stateWith = (...targets: readonly ObservedNpmTarget[]): ObservedState => {
  return {
    bumped: [],
    commit: RELEASED_COMMIT,
    defaultBranch: 'main',
    files: [],
    sites: [],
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
 * `@acme/widgets` 1.3.0 as made in `prod`, for the plan's lists of versions awaiting approval, approved or rejected.
 */
export const WAITING: LaneRelease = {
  lane: 'prod',
  prerelease: false,
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * `@acme/widgets` 1.3.0 published on the registry from {@link RELEASED_COMMIT}.
 */
export const PUBLISHED: Option.Option<RegistryVersion> = Option.some({
  gitHead: Option.some(RELEASED_COMMIT),
  shasum: Option.some('sha1-widgets'),
  status: 'published',
  version: '1.3.0',
});

/**
 * The `prod` Deployment of `@acme/widgets` 1.3.0 awaiting approval.
 */
export const PENDING_DEPLOYMENT: Deployment = {
  environment: 'widgets/prod',
  id: 3,
  payload: {
    handle: '@acme/widgets@1.3.0',
    run: 'run-1',
    target: '@acme/widgets',
    version: '1.3.0',
  },
  ref: 'widgets@1.3.0',
  statuses: [
    {
      description: 'Awaiting approval on npm.',
      state: 'pending',
    },
  ],
};

/**
 * `@acme/widgets` 1.3.0 staged, tagged, drafted and recorded as
 * pending: as an earlier version beside a newer one in the manifest.
 */
export const EARLIER_WAITING: ObservedVersion = {
  deployment: Option.some(PENDING_DEPLOYMENT),
  registry: STAGED,
  rejected: false,
  releases: [DRAFT],
  tag: TAGGED,
  version: '1.3.0',
};

/**
 * The published GitHub Release of `@acme/widgets` 1.4.0.
 */
const NEWER_RELEASE: GitHubRelease = {
  assets: [attachedAsset(9, 'acme-widgets-1.4.0.tgz')],
  body: '',
  draft: false,
  id: 9,
  name: 'widgets@1.4.0',
  prerelease: false,
  tag: 'widgets@1.4.0',
};

/**
 * `@acme/widgets` at 1.4.0, published with its GitHub Release, beside the given earlier versions.
 */
export const releasedNewer = (...earlier: readonly ObservedVersion[]): ObservedNpmTarget => {
  return {
    deployment: Option.none(),
    deployments: [],
    distTags: {},
    earlier,
    kind: 'npm',
    published: ['1.2.0', '1.4.0'],
    registry: Option.some({
      gitHead: Option.some(RELEASED_COMMIT),
      shasum: Option.some('sha1-widgets-1.4.0'),
      status: 'published',
      version: '1.4.0',
    }),
    rejected: false,
    releases: [NEWER_RELEASE],
    tag: {
      commit: Option.some(RELEASED_COMMIT),
      name: 'widgets@1.4.0',
    },
    version: '1.4.0',
    workspace: '@acme/widgets',
  };
};

/**
 * A plan of `widgets` with the given releases and nothing else.
 */
export const planOf = (...releases: readonly PlannedRelease[]): ReleasePlan => {
  return {
    approved: [],
    awaitingApproval: [],
    deploys: [],
    drift: [],
    filePublications: [],
    fileReleases: [],
    notices: [],
    project: 'widgets',
    rejected: [],
    rejectedFiles: [],
    releases,
    signOffs: [],
    siteDeploys: [],
    siteReleases: [],
    superseded: [],
    waitingFiles: [],
  };
};
