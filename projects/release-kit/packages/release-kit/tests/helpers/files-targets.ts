import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';

/**
 * A target of a configuration, as it is written.
 */
type TargetInput = ReleaseConfigInput['targets'][number];

/**
 * The lanes of a Project of files only: one `release` lane without approval.
 */
export const OPEN_LANES: ReleaseConfigInput['lanes'] = {
  prod: {
    approval: false,
    source: 'release',
  },
};

/**
 * A `files` target of one schema file.
 */
export const FILES_TARGET: TargetInput = {
  files: [
    {
      file: 'schema.json',
      name: 'schema.json',
    },
  ],
  kind: 'files',
  workspace: '@acme/widgets',
};

/**
 * The npm target of the same workspace.
 */
export const NPM_TARGET: TargetInput = {
  kind: 'npm',
  workspace: '@acme/widgets',
};

/**
 * The Pages target of the same workspace.
 */
export const PAGES_TARGET: TargetInput = {
  kind: 'pages',
  outputDirectory: 'dist',
  workspace: '@acme/widgets',
};
