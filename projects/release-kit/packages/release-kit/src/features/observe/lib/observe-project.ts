import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Predicate, Record, Tuple } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { observeFiles } from '#src/features/observe/lib/observe-files.ts';
import { observeRemovedFiles } from '#src/features/observe/lib/observe-removed-files.ts';
import { observeSites } from '#src/features/observe/lib/observe-site.ts';
import { manifestVersion, READ_CONCURRENCY, tagFact, wellFormedVersion } from '#src/features/observe/lib/observed-facts.ts';
import { deployedEnvironments, deploymentOf, isFilesDeployment, isOpen } from '#src/features/observe/model/deployments.ts';
import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';

/**
 * The Deployments of the Project's `release` and `dispatch` lanes, newest first within each lane.
 */
export const releaseDeployments = Effect.fn('releaseDeployments')(function* (config: ReleaseConfig) {
  const gitHub = yield* GitHub;

  const deployments = yield* Effect.forEach(
    deployedEnvironments(config),
    (environment) => {
      return gitHub.deployments(environment);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  return Array.flatten(deployments);
});

/**
 * Whether observing may go on without the Deployments: `status` reports what it could read, while a plan, which
 * decides on the rejections the Deployments record, needs them.
 */
type DeploymentsRead = 'optional' | 'required';

/**
 * What the caller decides of an observation: the workspaces its pending
 * changesets bump, and whether the Deployments may stay unread.
 */
interface ObserveOptions {
  readonly bumped: readonly string[];
  readonly read: DeploymentsRead;
}

/**
 * The Deployments of the Project's lanes where they may be unread: none,
 * and the refusal's message and fix, where GitHub refused the read.
 */
const readableDeployments = Effect.fn('readableDeployments')(function* (config: ReleaseConfig, read: DeploymentsRead) {
  if (read !== 'required') {
    return yield* releaseDeployments(config).pipe(
      Effect.map((deployments) => {
        return {
          deployments,
        };
      }),
      Effect.catchReason('GitHubRequestFailed', 'GitHubRefused', (_refusal, failure) => {
        return Effect.succeed({
          deployments: Array.empty<Deployment>(),
          deploymentsUnread: `${failure.message} ${failure.fix}`,
        });
      }),
    );
  }

  return {
    deployments: yield* releaseDeployments(config),
  };
});

/**
 * Whether a Deployment of one of the Project's lanes records an npm target's version as rejected; the rejection of a
 * `files` target of its workspace says nothing about the registry's version.
 */
export const rejectionRecorded = Effect.fn('rejectionRecorded')(function* (config: ReleaseConfig, workspace: string, version: string) {
  const deployments = yield* releaseDeployments(config);

  return recordsRejection(Array.filter(deployments, Predicate.not(isFilesDeployment)), workspace, version);
});

/**
 * A version of a target's workspace and the tag its release is under.
 */
interface TaggedVersion {
  readonly tag: string;
  readonly version: string;
  readonly workspace: string;
}

/**
 * A target's release facts at one version under its tag: the tag, the GitHub Releases on it, the version on the
 * registry, whether a rejection is recorded and its Deployment, among the release lanes' Deployments.
 */
const observeVersion = Effect.fn('observeVersion')(function* ({ tag: name, version, workspace }: TaggedVersion, deployments: readonly Deployment[]) {
  const gitHub = yield* GitHub;
  const npm = yield* Npm;

  const facts = yield* Effect.all(
    {
      registry: npm.version(workspace, version),
      releases: gitHub.releases(name),
      tag: gitHub.tag(name),
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  const observed: ObservedVersion = {
    deployment: deploymentOf(deployments, workspace, version),
    registry: facts.registry,
    rejected: recordsRejection(deployments, workspace, version),
    releases: facts.releases,
    tag: tagFact(name, facts.tag),
    version,
  };

  return observed;
});

/**
 * The Deployments of a target's versions other than the given one
 * that are open or record a rejection, one per version, the newest.
 */
const earlierDeployments = (deployments: readonly Deployment[], workspace: string, version: string) => {
  const unsettled = Array.filter(deployments, (deployment) => {
    if (deployment.payload.target !== workspace || deployment.payload.version === version) {
      return false;
    }

    return isOpen(deployment) || recordsRejection([deployment], workspace, deployment.payload.version);
  });

  return Array.dedupeWith(unsettled, (first, second) => {
    return first.payload.version === second.payload.version;
  });
};

/**
 * A target's release facts at each version other than its manifest's whose
 * Deployment is open or rejected, under the tag the Deployment's ref names.
 */
const observeEarlier = (workspace: string, version: string, deployments: readonly Deployment[]) => {
  return Effect.forEach(
    earlierDeployments(deployments, workspace, version),
    (deployment) => {
      return observeVersion(
        {
          tag: deployment.ref,
          version: deployment.payload.version,
          workspace,
        },
        deployments,
      );
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );
};

/**
 * What the registry holds of a package: its dist-tags and its published versions, read together.
 */
const observeRegistry = Effect.fn('observeRegistry')(function* (workspace: string) {
  const npm = yield* Npm;

  return yield* Effect.all(
    {
      distTags: npm.distTags(workspace),
      published: npm.published(workspace),
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );
});

/**
 * Checks every version observed of an npm target ({@link wellFormedVersion}): its manifest's, the registry's
 * published ones, its dist-tags' and its lane Deployments'.
 */
const wellFormedVersions = Effect.fn('wellFormedVersions')(function* (observed: ObservedNpmTarget) {
  const sources = Tuple.make(
    Tuple.make('its manifest', [observed.version]),
    Tuple.make('the registry', observed.published),
    Tuple.make('its dist-tags', Record.values(observed.distTags)),
    Tuple.make(
      'its lane Deployments',
      Array.map(observed.deployments, (deployment) => {
        return deployment.payload.version;
      }),
    ),
  );

  yield* Effect.forEach(
    sources,
    ([source, versions]) => {
      return Effect.forEach(versions, wellFormedVersion(observed.workspace, source), {
        concurrency: 1,
        discard: true,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * An npm target's release facts at its manifest's version and at each earlier
 * version ({@link observeEarlier}), its dist-tags and published versions on the
 * registry ({@link observeRegistry}), and its Deployments in the Project's lanes.
 */
const observeNpmTarget = Effect.fn('observeNpmTarget')(function* (target: Target, workspace: Workspace, deployments: readonly Deployment[]) {
  const version = yield* manifestVersion(target, workspace);

  const current = yield* observeVersion(
    {
      tag: releaseTag(target, version),
      version,
      workspace: workspace.name,
    },
    deployments,
  );

  const earlier = yield* observeEarlier(workspace.name, version, deployments);

  const registry = yield* observeRegistry(workspace.name);

  const observed: ObservedNpmTarget = {
    ...current,
    deployments: Array.filter(deployments, (deployment) => {
      return deployment.payload.target === workspace.name;
    }),
    distTags: registry.distTags,
    earlier,
    kind: 'npm',
    published: registry.published,
    workspace: workspace.name,
  };

  yield* wellFormedVersions(observed);

  return observed;
});

/**
 * The release facts of the Project's targets, kind by kind, read with bounded concurrency. The Deployments of a `files`
 * target are its own, and never counted as those of an npm or Pages target of the same workspace; they also say what is
 * left of one the configuration no longer has ({@link observeRemovedFiles}).
 */
const observeTargets = Effect.fn('observeTargets')(function* (targets: readonly TargetWorkspace[], deployments: readonly Deployment[]) {
  const others = Array.filter(deployments, Predicate.not(isFilesDeployment));

  const npmTargets = Array.filter(targets, ({ target }) => {
    return target.kind === 'npm';
  });

  const observed = yield* Effect.forEach(
    npmTargets,
    ({ target, workspace }) => {
      return observeNpmTarget(target, workspace, others);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  return {
    files: yield* observeFiles(targets, deployments, observed),
    ...(yield* observeRemovedFiles(targets, deployments, observed)),
    sites: yield* observeSites(targets, others),
    targets: observed,
  };
});

/**
 * One Project's durable state, read in one snapshot through the platform services: the commit checked
 * out, the repository's default branch and each target's release facts ({@link observeTargets}), with
 * the workspaces the caller read its pending changesets to bump. Where `read` is `optional`, a
 * refused read of the Deployments leaves them out and says so in `deploymentsUnread`.
 */
export const observeProject = Effect.fn('observeProject')(function* (config: ReleaseConfig, targets: readonly TargetWorkspace[], { bumped, read }: ObserveOptions) {
  const git = yield* Git;
  const gitHub = yield* GitHub;
  const commit = yield* git.head;
  const defaultBranch = yield* gitHub.defaultBranch;
  const { deployments, ...unread } = yield* readableDeployments(config, read);
  const observed = yield* observeTargets(targets, deployments);

  const state: ObservedState = {
    bumped,
    commit,
    defaultBranch,
    ...unread,
    ...observed,
  };

  return state;
});
