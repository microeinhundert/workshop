import { Array, Struct } from 'effect';

import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import type { ObservedFilesVersion } from '#src/features/observe/model/observed-state.ts';
import type { FilePublication, WaitingFiles } from '#src/features/plan/model/files-plan.ts';
import type { Deployment, RecordedFile } from '#src/shared/model/github-records.ts';
import { FILES_CONFIG, filesDeployment, publicationOf } from '#tests/helpers/observed-files.ts';

/**
 * A release file as a configuration declares it.
 */
type ReleaseFileInput = Extract<
  ReleaseConfigInput['targets'][number],
  {
    readonly kind: 'files';
  }
>['files'][number];

/**
 * The archive of `@acme/widgets`, packed from a folder a person builds by hand.
 */
export const HANDMADE_ARCHIVE: ReleaseFileInput = {
  builder: 'person',
  name: 'widgets-{version}.tar.gz',
  pack: ['dist/widgets'],
};

/**
 * A Project of `@acme/widgets` that releases the given files and claims the repository's latest badge.
 */
export const releasing = (...files: readonly ReleaseFileInput[]): ReleaseConfigInput => {
  return {
    ...FILES_CONFIG,
    github: {
      latest: true,
    },
    targets: [
      {
        files,
        kind: 'files',
        tag: 'widgets@{version}',
        workspace: '@acme/widgets',
      },
    ],
  };
};

/**
 * `@acme/widgets` with its schema from the workflow and its archive from a person.
 */
export const PERSON_CONFIG = releasing(
  {
    file: 'schema.json',
    name: 'schema.json',
  },
  HANDMADE_ARCHIVE,
);

/**
 * `@acme/widgets` whose only file is a person's.
 */
export const ONLY_PERSON_CONFIG = releasing(HANDMADE_ARCHIVE);

/**
 * Who builds a file of {@link PERSON_CONFIG}, by its name at a version.
 */
const handmadeBuilder = (name: string): RecordedFile['builder'] => {
  if (name !== 'schema.json') {
    return 'person';
  }

  return 'workflow';
};

/**
 * A version of `@acme/widgets` whose archive a person builds.
 */
export const handmadeVersion = (observed: ObservedFilesVersion): ObservedFilesVersion => {
  return {
    ...observed,
    files: Array.map(observed.files, (file) => {
      return Struct.assign(file, {
        builder: handmadeBuilder(file.name),
      });
    }),
  };
};

/**
 * The publication in `prod` of a version whose archive a person builds.
 */
export const handmadePublication = (version: string): FilePublication => {
  const publication = publicationOf(version);

  return {
    ...publication,
    files: Array.map(publication.files, ({ name }) => {
      return {
        builder: handmadeBuilder(name),
        name,
      };
    }),
  };
};

/**
 * The Deployment into `prod` of a version whose archive a person builds, with no status yet.
 */
export const handmadeDeployment = (version: string): Deployment => {
  const deployment = filesDeployment(version, []);

  return {
    ...deployment,
    payload: {
      ...deployment.payload,
      files: handmadePublication(version).files,
    },
  };
};

/**
 * What the world shows of `@acme/widgets` 1.3.0 while its draft, with the given files, waits for the archive.
 */
export const waitingFiles = (...attached: readonly string[]) => {
  return {
    deployments: ['1.3.0: pending'],
    latest: null,
    releases: {
      'widgets@1.3.0': `draft with ${Array.join(attached, ', ')}`,
    },
  };
};

/**
 * A version in `prod` that waits for the archive a person builds.
 */
export const waitingArchive = (version: string): WaitingFiles => {
  return {
    files: [`widgets-${version}.tar.gz`],
    lane: 'prod',
    prerelease: false,
    tag: `widgets@${version}`,
    version,
    workspace: '@acme/widgets',
  };
};
