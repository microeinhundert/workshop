import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Option, pipe, Result, Struct } from 'effect';

import type { FilesTarget } from '#src/features/config/model/release-config.ts';
import { type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import { manifestVersion, READ_CONCURRENCY, tagFact, wellFormedVersion } from '#src/features/observe/lib/observed-facts.ts';
import { deploymentOf, isFilesDeployment, releasedOnce } from '#src/features/observe/model/deployments.ts';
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
export const declaredFiles = (target: FilesTarget, version: string) => {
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
export const releaseFilesOf = (target: FilesTarget, version: string, deployment: Option.Option<Deployment>) => {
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
 * The tag a version of files is released under: the ref its Deployment names, whatever the configuration says since, or
 * the configuration's where it has no Deployment yet.
 */
export const filesTagOf = (target: FilesTarget, version: string, deployment: Option.Option<Deployment>) => {
  return Option.match(deployment, {
    onNone: () => {
      return releaseTag(target, version);
    },
    onSome: Struct.get('ref'),
  });
};

/**
 * Release files as the GitHub Releases on their version's tag hold them.
 */
export const heldBy = (files: readonly RecordedFile[], releases: readonly GitHubRelease[]) => {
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
 * Those of the given Deployments that are of a workspace's `files` target.
 */
export const filesDeployments = (deployments: readonly Deployment[], workspace: string) => {
  return Array.filter(deployments, (deployment) => {
    return isFilesDeployment(deployment) && deployment.payload.target === workspace;
  });
};

/**
 * A `files` target's release facts at one version under its tag ({@link filesTagOf}).
 */
export const observeFilesVersion = Effect.fn('observeFilesVersion')(function* ({ deployments, target, workspace }: DeployedFiles, version: string) {
  const gitHub = yield* GitHub;
  const deployment = deploymentOf(deployments, workspace.name, version);
  const name = filesTagOf(target, version, deployment);

  const facts = yield* Effect.all(
    {
      releases: gitHub.releases(name),
      tag: gitHub.tag(name),
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );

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
 * The newest Deployment of each version other than the manifest's that none says is released: one still open, one that
 * failed, which a run tries again, and a rejected one, whose draft may be left.
 */
const earlierDeployments = (deployments: readonly Deployment[], version: string) => {
  return pipe(
    deployments,
    Array.filter(({ payload }) => {
      return payload.version !== version && !releasedOnce(deployments, payload.version);
    }),
    Array.dedupeWith((first, second) => {
      return first.payload.version === second.payload.version;
    }),
  );
};

/**
 * The release facts of a target's versions a run still has to settle beside the manifest's, each under the tag its
 * Deployment's ref names. Every version its Deployments name is checked first ({@link wellFormedVersion}).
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
    ({ payload }) => {
      return observeFilesVersion(deployed, payload.version);
    },
    {
      concurrency: READ_CONCURRENCY,
    },
  );
});

/**
 * A `files` target's release facts at its manifest's version and at each earlier one still to settle
 * ({@link observeEarlierFiles}), with its Deployments.
 */
const observeFilesTarget = Effect.fn('observeFilesTarget')(function* (deployed: DeployedFiles) {
  const { deployments, target, workspace } = deployed;
  const version = yield* manifestVersion(target, workspace);

  yield* wellFormedVersion(workspace.name, 'its manifest')(version);

  const earlier = yield* observeEarlierFiles(deployed, version);
  const current = yield* observeFilesVersion(deployed, version);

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
 * The configuration's `files` targets, each with its workspace and those of the given Deployments that are its own.
 */
const deployedFiles = (targets: readonly TargetWorkspace[], deployments: readonly Deployment[]) => {
  return Array.filterMap(targets, ({ target, workspace }) => {
    if (target.kind !== 'files') {
      return Result.failVoid;
    }

    return Result.succeed<DeployedFiles>({
      deployments: filesDeployments(deployments, workspace.name),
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
