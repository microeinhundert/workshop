import { Array, Option } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedFile, ObservedFiles, ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import type { FilePublication, FileRelease } from '#src/features/plan/model/files-plan.ts';
import type { Deployment, DeploymentStatus, GitHubRelease } from '#src/shared/model/github-records.ts';
import { RELEASED_COMMIT } from '#tests/helpers/fake-world.ts';
import { attachedAsset } from '#tests/helpers/release-assets.ts';

/**
 * A Project of files only: `@acme/widgets`, tagged `widgets@<version>`, releases a schema as it lies in the repository
 * and an archive of what its `compile` script builds, into one `prod` lane without approval.
 */
export const FILES_CONFIG: ReleaseConfigInput = {
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'widgets',
  targets: [
    {
      files: [
        {
          file: 'schema.json',
          name: 'schema.json',
        },
        {
          buildScript: 'compile',
          name: 'widgets-{version}.tar.gz',
          pack: ['dist/widgets'],
        },
      ],
      kind: 'files',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
};

/**
 * {@link FILES_CONFIG} after its target changed: new versions are tagged `studio@<version>` and go into `stable`.
 */
export const RETAGGED_CONFIG: ReleaseConfigInput = {
  ...FILES_CONFIG,
  lanes: {
    ...FILES_CONFIG.lanes,
    stable: {
      approval: false,
      source: 'release',
    },
  },
  targets: Array.map(FILES_CONFIG.targets, (target) => {
    return {
      ...target,
      lanes: ['stable'],
      tag: 'studio@{version}',
    };
  }),
};

/**
 * The release files of {@link FILES_CONFIG} at a version, each whole on the GitHub Release where its name is among the
 * attached ones.
 */
const filesAt = (version: string, attached: readonly string[]): readonly ObservedFile[] => {
  return Array.map(['schema.json', `widgets-${version}.tar.gz`], (name): ObservedFile => {
    return {
      builder: 'workflow',
      name,
      whole: Array.contains(attached, name),
    };
  });
};

/**
 * A version of `@acme/widgets` with nothing of its release made.
 */
export const unreleasedFiles = (version: string): ObservedFilesVersion => {
  return {
    deployment: Option.none(),
    files: filesAt(version, []),
    rejected: false,
    releases: [],
    tag: {
      commit: Option.none(),
      name: `widgets@${version}`,
    },
    version,
  };
};

/**
 * The GitHub Release of a version of `@acme/widgets`, carrying the given files.
 */
const releaseWith = (version: string, draft: boolean, attached: readonly string[]): GitHubRelease => {
  return {
    assets: Array.map(attached, (name) => {
      return attachedAsset(7, name);
    }),
    body: '',
    draft,
    id: 7,
    name: `widgets@${version}`,
    prerelease: false,
    tag: `widgets@${version}`,
  };
};

/**
 * A version of `@acme/widgets` tagged and drafted, the draft carrying the given files.
 */
export const draftedFiles = (version: string, ...attached: readonly string[]): ObservedFilesVersion => {
  return {
    ...unreleasedFiles(version),
    files: filesAt(version, attached),
    releases: [releaseWith(version, true, attached)],
    tag: {
      commit: Option.some(RELEASED_COMMIT),
      name: `widgets@${version}`,
    },
  };
};

/**
 * A version of `@acme/widgets` whose published GitHub Release carries the given files.
 */
export const publishedFiles = (version: string, ...attached: readonly string[]): ObservedFilesVersion => {
  return {
    ...draftedFiles(version, ...attached),
    releases: [releaseWith(version, false, attached)],
  };
};

/**
 * The Deployment of a version's files in a lane, its statuses newest first.
 */
export const filesDeployment = (version: string, statuses: readonly DeploymentStatus[], lane = 'prod'): Deployment => {
  return {
    environment: `widgets/${lane}`,
    id: 11,
    payload: {
      files: Array.map(filesAt(version, []), ({ builder, name }) => {
        return {
          builder,
          name,
        };
      }),
      handle: `widgets@${version}`,
      kind: 'files',
      run: 'run-1',
      target: '@acme/widgets',
      version,
    },
    ref: `widgets@${version}`,
    statuses,
  };
};

/**
 * The status of a Deployment that released a version's files.
 */
export const FILES_PUBLISHED: DeploymentStatus = {
  description: 'Every release file is attached and the GitHub Release is published.',
  state: 'success',
};

/**
 * `@acme/widgets` observed at its manifest's version, beside its Deployments and the given earlier versions.
 */
export const observedFiles = (current: ObservedFilesVersion, deployments: readonly Deployment[] = [], ...earlier: readonly ObservedFilesVersion[]): ObservedFiles => {
  return {
    ...current,
    deployments,
    earlier,
    kind: 'files',
    workspace: '@acme/widgets',
  };
};

/**
 * The release of `@acme/widgets` 1.3.0 into `prod` with both its files.
 */
export const FILE_RELEASE: FileRelease = {
  awaited: [],
  commit: RELEASED_COMMIT,
  drafted: false,
  files: ['schema.json', 'widgets-1.3.0.tar.gz'],
  lane: 'prod',
  prerelease: false,
  tag: 'widgets@1.3.0',
  version: '1.3.0',
  workspace: '@acme/widgets',
};

/**
 * The publication of `@acme/widgets` at a version in `prod`.
 */
export const publicationOf = (version: string): FilePublication => {
  return {
    files: [
      {
        builder: 'workflow',
        name: 'schema.json',
      },
      {
        builder: 'workflow',
        name: `widgets-${version}.tar.gz`,
      },
    ],
    lane: 'prod',
    prerelease: false,
    tag: `widgets@${version}`,
    version,
    workspace: '@acme/widgets',
  };
};
