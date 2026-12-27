import type { Workspace } from '@microeinhundert/workspaces';
import { Array, Effect, Function, Option, pipe, Predicate, Result, Struct } from 'effect';

import type { NamedVersion } from '#src/features/config/model/person-files.ts';
import type { FilesTarget, ReleaseConfig } from '#src/features/config/model/release-config.ts';
import { type ReleaseFile, withVersion } from '#src/features/config/model/release-files.ts';
import { manifestVersion, READ_CONCURRENCY, tagFact, wellFormedVersion } from '#src/features/observe/lib/observed-facts.ts';
import { deploymentOf, isFilesDeployment, releasedOnce } from '#src/features/observe/model/deployments.ts';
import type { ObservedFile, ObservedFiles, ObservedFilesVersion, ObservedNpmTarget } from '#src/features/observe/model/observed-state.ts';
import { recordsRejection } from '#src/features/observe/model/rejection.ts';
import { npmTargetOf } from '#src/features/plan/model/release-lanes.ts';
import { releaseTag } from '#src/features/plan/model/release-tag.ts';
import type { TargetWorkspace } from '#src/features/workspaces/lib/target-workspaces.ts';
import { GitHub } from '#src/shared/api/github.ts';
import { Npm } from '#src/shared/api/npm.ts';
import { carriesAsset, type Deployment, type GitHubRelease, type RecordedFile } from '#src/shared/model/github-records.ts';

/**
 * What the npm target of a `files` target's workspace says of the release they share: its Deployments in the Project's
 * lanes, whose recorded rejection is the files' too, and the versions npm has published.
 */
interface NpmSibling {
  readonly deployments: readonly Deployment[];
  readonly published: readonly string[];
}

/**
 * A `files` target with its workspace, its Deployments in the Project's lanes and its workspace's npm target, where it
 * has one.
 */
interface DeployedFiles {
  readonly deployments: readonly Deployment[];
  readonly sibling: Option.Option<NpmSibling>;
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
 * What the npm target of a workspace says of the release its files share ({@link NpmSibling}), read from npm and from
 * the given Deployments of the Project's lanes; none where the workspace has no such target.
 */
export const npmSibling = Effect.fn('npmSibling')(function* (config: ReleaseConfig, workspace: string, deployments: readonly Deployment[]) {
  if (Option.isNone(npmTargetOf(config, workspace))) {
    return Option.none<NpmSibling>();
  }

  const npm = yield* Npm;
  const published = yield* npm.published(workspace);

  return Option.some<NpmSibling>({
    deployments: Array.filter(deployments, Predicate.not(isFilesDeployment)),
    published,
  });
});

/**
 * Whether npm has published a version, given only beside an npm target.
 */
const npmFact = (sibling: Option.Option<NpmSibling>, version: string): Pick<ObservedFilesVersion, 'npmPublished'> => {
  return Option.match(sibling, {
    onNone: Function.constant({}),
    onSome: ({ published }) => {
      return {
        npmPublished: Array.contains(published, version),
      };
    },
  });
};

/**
 * What the gate of a version's release asks beside its files: whether npm has published it ({@link npmFact}), and
 * whether its rejection is recorded, on one of the given Deployments of the target or on one of its workspace's npm
 * target, whose release the files are part of.
 */
export const gateFacts = (deployments: readonly Deployment[], sibling: Option.Option<NpmSibling>, { version, workspace }: NamedVersion) => {
  const ofNpm = Option.match(sibling, {
    onNone: Array.empty<Deployment>,
    onSome: Struct.get('deployments'),
  });

  return {
    ...npmFact(sibling, version),
    rejected: recordsRejection([...deployments, ...ofNpm], workspace, version),
  };
};

/**
 * A `files` target's release facts at one version under its tag ({@link filesTagOf}).
 */
export const observeFilesVersion = Effect.fn('observeFilesVersion')(function* ({ deployments, sibling, target, workspace }: DeployedFiles, version: string) {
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
    ...gateFacts(deployments, sibling, {
      version,
      workspace: workspace.name,
    }),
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
 * The configuration's `files` targets, each with its workspace, those of the given Deployments that are its own and
 * the npm target of its workspace among the observed ones.
 */
const deployedFiles = (targets: readonly TargetWorkspace[], deployments: readonly Deployment[], npmTargets: readonly ObservedNpmTarget[]) => {
  return Array.filterMap(targets, ({ target, workspace }) => {
    if (target.kind !== 'files') {
      return Result.failVoid;
    }

    return Result.succeed<DeployedFiles>({
      deployments: filesDeployments(deployments, workspace.name),
      sibling: Array.findFirst(npmTargets, (observed) => {
        return observed.workspace === workspace.name;
      }),
      target,
      workspace,
    });
  });
};

/**
 * The release facts of each `files` target ({@link observeFilesTarget}), read with bounded concurrency, beside the
 * Project's npm targets as they were observed.
 */
export const observeFiles = Effect.fn('observeFiles')((targets: readonly TargetWorkspace[], deployments: readonly Deployment[], npmTargets: readonly ObservedNpmTarget[]) => {
  return Effect.forEach(deployedFiles(targets, deployments, npmTargets), observeFilesTarget, {
    concurrency: READ_CONCURRENCY,
  });
});
