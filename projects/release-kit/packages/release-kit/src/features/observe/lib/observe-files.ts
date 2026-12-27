import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option, pipe, type Predicate, Result } from 'effect';

import type { FilesTarget } from '#src/features/config/model/release-config.ts';
import { type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import { manifestVersion, READ_CONCURRENCY, tagFact, wellFormedVersion } from '#src/features/observe/lib/observed-facts.ts';
import { deploymentOf, isOpen } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { carriesAsset, type Deployment, type GitHubRelease, type RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * A `files` target with its workspace and its Deployments in the Project's lanes.
 */
interface DeployedFiles {
  readonly deployments: readonly Deployment[];
  readonly target: FilesTarget;
  readonly workspace: Workspace;
}

/**
 * Who builds a release file: a person where the configuration says so, else the workflow, on whichever runner.
 */
const builderOf = ({ builder }: ReleaseFile): RecordedFile['builder'] => {
  if (builder !== 'person') {
    return 'workflow';
  }

  return 'person';
};

/**
 * The release files a configuration declares, by their names at a version.
 */
const declaredFiles = (target: FilesTarget, version: string) => {
  return Array.map(target.files, (file): RecordedFile => {
    return {
      builder: builderOf(file),
      name: withVersion(file.name, version),
    };
  });
};

/**
 * The release files of a version: those its Deployment recorded, whatever the configuration says since, or those
 * declared where it has no Deployment yet.
 */
const releaseFilesOf = (target: FilesTarget, version: string, deployment: Option.Option<Deployment>) => {
  return pipe(
    deployment,
    Option.flatMapNullishOr(({ payload }) => {
      return payload.files;
    }),
    Option.getOrElse(() => {
      return declaredFiles(target, version);
    }),
  );
};

/**
 * Release files as the GitHub Releases on their version's tag hold them.
 */
const heldBy = (files: readonly RecordedFile[], releases: readonly GitHubRelease[]) => {
  return Array.map(files, ({ builder, name }): ObservedFile => {
    return {
      builder,
      name,
      whole: Array.some(releases, (release) => {
        return carriesAsset(release, name);
      }),
    };
  });
};

/**
 * A `files` target's release facts at one version under its tag.
 */
const observeFilesVersion = Effect.fn('observeFilesVersion')(function* ({ deployments, target, workspace }: DeployedFiles, version: string, name: string) {
  const gitHub = yield* GitHub;

  const facts = yield* Effect.all(
    {
      releases: gitHub.releases(name),
      tag: gitHub.tag(name),
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

  const deployment = deploymentOf(deployments, workspace.name, version);

  const observed: ObservedFilesVersion = {
    deployment,
    files: heldBy(releaseFilesOf(target, version, deployment), facts.releases),
    rejected: recordsRejection(deployments, workspace.name, version),
    releases: facts.releases,
    tag: tagFact(name, facts.tag),
    version,
  };

  return observed;
});

/**
 * The open Deployments of versions other than the manifest's, one per version.
 */
const earlierDeployments = (deployments: readonly Deployment[], version: string) => {
  return pipe(
    deployments,
    Array.filter(isOpen),
    Array.filter(({ payload }) => {
      return payload.version !== version;
    }),
    Array.dedupeWith((first, second) => {
      return first.payload.version === second.payload.version;
    }),
  );
};

/**
 * The release facts of a target's versions whose Deployment is still open beside the manifest's, each under the tag
 * that Deployment's ref names. Every version its Deployments name is checked first ({@link wellFormedVersion}).
 */
const observeEarlierFiles = Effect.fn('observeEarlierFiles')(function* (deployed: DeployedFiles, version: string) {
  yield* Effect.forEach(
    deployed.deployments,
    ({ payload }) => {
      return wellFormedVersion(deployed.workspace.name, 'its lane Deployments')(payload.version);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return yield* Effect.forEach(
    earlierDeployments(deployed.deployments, version),
    ({ payload, ref }) => {
      return observeFilesVersion(deployed, payload.version, ref);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );
});

/**
 * A `files` target's release facts at its manifest's version and at each earlier one still open
 * ({@link observeEarlierFiles}), with its Deployments.
 */
const observeFilesTarget = Effect.fn('observeFilesTarget')(function* (deployed: DeployedFiles) {
  const { deployments, target, workspace } = deployed;
  const version = yield* manifestVersion(target, workspace);

  yield* wellFormedVersion(workspace.name, 'its manifest')(version);

  const earlier = yield* observeEarlierFiles(deployed, version);
  const current = yield* observeFilesVersion(deployed, version, releaseTag(target, version));

  const observed: ObservedFiles = {
    ...current,
    deployments,
    earlier,
    kind: 'files',
    workspace: workspace.name,
  };

  return observed;
});

/**
 * Whether a Deployment is of a `files` target, not of an npm or Pages target of the same workspace.
 */
export const isFilesDeployment: Predicate.Predicate<Deployment> = ({ payload }) => {
  return payload.kind === 'files';
};

/**
 * The configuration's `files` targets, each with its workspace and those of the given Deployments that are its own.
 */
const deployedFiles = (targets: readonly TargetWorkspace[], deployments: readonly Deployment[]) => {
  return Array.filterMap(targets, ({ target, workspace }) => {
    if (target.kind !== 'files') {
      return Result.failVoid;
    }

    return Result.succeed<DeployedFiles>({
      deployments: Array.filter(deployments, (deployment) => {
        return isFilesDeployment(deployment) && deployment.payload.target === workspace.name;
      }),
      target,
      workspace,
    });
  });
};

/**
 * The release facts of each `files` target ({@link observeFilesTarget}), read with bounded concurrency.
 */
export const observeFiles = Effect.fn('observeFiles')((targets: readonly TargetWorkspace[], deployments: readonly Deployment[]) => {
  return Effect.forEach(deployedFiles(targets, deployments), observeFilesTarget, {
    concurrency: READ_CONCURRENCY,
  });
});
