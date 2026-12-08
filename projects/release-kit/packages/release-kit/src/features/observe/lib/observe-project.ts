import { Array, Effect, Option } from 'effect';

import type { ReleaseConfig, Target } from '#src/features/config/model/release-config.ts';
import { TargetUnversioned } from '#src/features/observe/model/observe-failures.ts';
import type { ObservedNpmTarget, ObservedState } from '#src/features/observe/model/observed-state.ts';
import { recordsRejection, releaseEnvironments } from '#src/features/observe/model/rejection.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import type { Workspace } from '#src/features/workspaces/model/package-manifest.ts';
import { Git } from '#src/shared/api/git.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import type { TagRef } from '#src/shared/model/github-records.ts';

/**
 * How many platform reads `observe` has in flight at once.
 */
const READ_CONCURRENCY = 4;

/**
 * Whether a Deployment of one of the Project's `release` lanes records a target's version as rejected.
 */
export const rejectionRecorded = Effect.fn('rejectionRecorded')(function* (config: ReleaseConfig, workspace: string, version: string) {
  const gitHub = yield* GitHub;

  const deployments = yield* Effect.forEach(
    releaseEnvironments(config),
    (environment) => {
      return gitHub.deployments(environment);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  return recordsRejection(Array.flatten(deployments), workspace, version);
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
 * An npm target's release facts at its manifest's version: its tag, the GitHub Releases on it, the version on the
 * registry and whether a rejection is recorded.
 */
const observeNpmTarget = Effect.fn('observeNpmTarget')(function* (config: ReleaseConfig, target: Target, workspace: Workspace) {
  const gitHub = yield* GitHub;
  const npm = yield* Npm;
  const version = yield* manifestVersion(target, workspace);
  const name = releaseTag(target, version);

  const facts = yield* Effect.all(
    {
      published: npm.published(workspace.name),
      registry: npm.version(workspace.name, version),
      rejected: rejectionRecorded(config, workspace.name, version),
      releases: gitHub.releases(name),
      tag: gitHub.tag(name),
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  const observed: ObservedNpmTarget = {
    kind: 'npm',
    published: facts.published,
    registry: facts.registry,
    rejected: facts.rejected,
    releases: facts.releases,
    tag: tagFact(name, facts.tag),
    version,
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

  const npmTargets = Array.filter(targets, ({ target }) => {
    return target.kind === 'npm';
  });

  const observed = yield* Effect.forEach(
    npmTargets,
    ({ target, workspace }) => {
      return observeNpmTarget(config, target, workspace);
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
