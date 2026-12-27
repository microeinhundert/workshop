import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { FILES_CONFIG } from '#tests/helpers/observed-files.ts';

/**
 * A Project of files built on three runners: a schema by the build job, a program for macOS that the `compile` script
 * builds on a macOS runner, and a manual that the `manual` script builds on a self-hosted one.
 */
export const RUNNERS_CONFIG: ReleaseConfigInput = {
  ...FILES_CONFIG,
  targets: [
    {
      files: [
        {
          file: 'schema.json',
          name: 'schema.json',
        },
        {
          builder: {
            runsOn: 'macos-26',
          },
          buildScript: 'compile',
          name: 'widgets-{version}-macos.tar.gz',
          pack: ['dist/widgets'],
        },
        {
          builder: {
            runsOn: ['self-hosted', 'Linux'],
          },
          buildScript: 'manual',
          file: 'dist/manual.pdf',
          name: 'manual.pdf',
        },
      ],
      kind: 'files',
      tag: 'widgets@{version}',
      workspace: '@acme/widgets',
    },
  ],
};
