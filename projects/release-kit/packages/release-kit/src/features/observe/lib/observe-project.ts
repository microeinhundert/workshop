import { Array, Effect, Option } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { deployedEnvironments, deploymentOf, isOpen } from '#src/features/observe/model/deployments.ts';
import { TargetUnversioned } from '#src/features/observe/model/observe-failures.ts';
import type { ObservedNpmTarget, ObservedState, ObservedVersion } from '#src/features/observe/model/observed-state.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import type { Deployment, TagRef } from '#src/shared/model/github-records.ts';

/**
 * How many reads each fan-out of `observe` has in flight at once. The fan-outs nest (the npm targets, then each
 * target's versions, then each version's registry, release and tag reads), so this bounds each level, and what is in
 * flight across all of them is bounded by the product of the levels, not by this number.
 */
const READ_CONCURRENCY = 4;

/**
 * The Deployments of the Project's `release` and `dispatch` lanes, newest first within each lane.
 */
const releaseDeployments = Effect.fn('releaseDeployments')(function* (config: ReleaseConfig) {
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
 * Whether a Deployment of one of the Project's lanes records a target's version as rejected.
 */
export const rejectionRecorded = Effect.fn('rejectionRecorded')(function* (config: ReleaseConfig, workspace: string, version: string) {
  const deployments = yield* releaseDeployments(config);

  return recordsRejection(deployments, workspace, version);
});

/**
 * The version a target's manifest declares, which its release is of.
 */
const manifestVersion = (target: Target, workspace: Workspace) => {
  return Effect.fromOption(Option.fromUndefinedOr(workspace.manifest.version)).pipe(
    Effect.mapError(() => {
      return TargetUnversioned.make({
        fix: `Give ${workspace.name}'s manifest (${workspace.folder}/package.json) a \`version\`, such as \`0.1.0\`.`,
        message: `The ${target.kind} target ${workspace.name} has no \`version\` in its manifest, so release-kit cannot tell which release to make.`,
      });
    }),
  );
};

/**
 * A release's tag as observed: its name, and the commit it points at where it exists.
 */
const tagFact = (name: string, found: Option.Option<TagRef>) => {
  return {
    commit: Option.map(found, (tag) => {
      return tag.commit;
    }),
    name,
  };
};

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
 * The Deployments of a target's versions other than the given one that are open or record a rejection, one per
 * version, the newest.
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
 * A target's release facts at each version other than its manifest's whose Deployment is open or rejected, under the
 * tag the Deployment's ref names.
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
 * An npm target's release facts at its manifest's version and at each earlier version ({@link observeEarlier}), its
 * dist-tags and its Deployments in the Project's lanes.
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

  return observed;
});

/**
 * One Project's durable state, read in one snapshot through the platform services: the commit checked out, the
 * repository's default branch and each npm target's release facts, read with bounded concurrency.
 */
export const observeProject = Effect.fn('observeProject')(function* (config: ReleaseConfig, targets: readonly TargetWorkspace[]) {
  const git = yield* Git;
  const gitHub = yield* GitHub;
  const commit = yield* git.head;
  const defaultBranch = yield* gitHub.defaultBranch;
  const deployments = yield* releaseDeployments(config);

  const npmTargets = Array.filter(targets, ({ target }) => {
    return target.kind === 'npm';
  });

  const observed = yield* Effect.forEach(
    npmTargets,
    ({ target, workspace }) => {
      return observeNpmTarget(target, workspace, deployments);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  const state: ObservedState = {
    commit,
    defaultBranch,
    targets: observed,
  };

  return state;
});
