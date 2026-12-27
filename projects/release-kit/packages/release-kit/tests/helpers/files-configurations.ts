import { Array } from 'effect';

import { defineConfig } from '#src/features/config/model/define-config.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';

/**
 * The lanes of a Project whose files need no approval.
 */
const OPEN_LANES: ReleaseConfigInput['lanes'] = {
  prod: {
    approval: false,
    source: 'release',
  },
};

/**
 * The lanes of a Project with an npm target, whose approval on npm is the lane's.
 */
const STAGED_LANES: ReleaseConfigInput['lanes'] = {
  prod: {
    approval: true,
    source: 'release',
  },
};

/**
 * A Project of the given targets and lanes, as `defineConfig` takes it.
 */
const project = (targets: ReleaseConfigInput['targets'], lanes: ReleaseConfigInput['lanes'] = OPEN_LANES) => {
  return defineConfig({
    lanes,
    name: 'widgets',
    targets,
    verify: {
      workflow: 'ci.yml',
    },
  });
};

/**
 * The platforms of the program below, each built on a runner of its own.
 */
const PLATFORMS = [
  {
    name: 'macos-arm64',
    runsOn: 'macos-26',
  },
  {
    name: 'macos-x64',
    runsOn: 'macos-26-intel',
  },
  {
    name: 'linux-x64',
    runsOn: 'ubuntu-latest',
  },
];

/**
 * The target of files beside a package or a site: files of the workflow, built and as they lie in the repository.
 */
const EXTRA_FILES: ReleaseConfigInput['targets'][number] = {
  files: [
    {
      buildScript: 'sbom',
      file: 'dist/sbom.json',
      name: 'widgets-{version}-sbom.json',
    },
    {
      file: 'schema.json',
      name: 'schema.json',
    },
  ],
  kind: 'files',
  workspace: '@acme/widgets',
};

/**
 * A configuration of the appendix of the decision on `files` targets, in neutral names.
 */
interface FilesConfiguration {
  readonly config: ReleaseConfigInput;
  readonly title: string;
}

/**
 * Every configuration of that appendix, typed as a `release.config.ts` types it, so the type check holds them as well
 * as the decoder.
 */
export const FILES_CONFIGURATIONS: readonly FilesConfiguration[] = [
  {
    config: project([
      {
        files: [
          {
            builder: 'person',
            name: 'widgets-{version}-large.tar.gz',
            pack: ['dist/large'],
          },
        ],
        kind: 'files',
        tag: 'widgets@{version}',
        workspace: '@acme/widgets',
      },
    ]),
    title: 'a large folder built by one person, in a Project of files only',
  },
  {
    config: project([
      {
        files: [
          {
            buildScript: 'schema',
            file: 'dist/schema.json',
            name: 'schema.json',
          },
        ],
        kind: 'files',
        workspace: '@acme/schema',
      },
    ]),
    title: 'a small file the workflow builds, attached as it is',
  },
  {
    config: project([
      {
        files: [
          ...Array.map(PLATFORMS, ({ name, runsOn }) => {
            return {
              builder: {
                runsOn,
              },
              buildScript: 'compile',
              name: `widgets-{version}-${name}.tar.gz`,
              pack: ['dist/widgets', 'LICENSE'],
            };
          }),
          {
            buildScript: 'compile:windows',
            file: 'dist/widgets.exe',
            name: 'widgets-{version}-windows-x64.exe',
          },
        ],
        kind: 'files',
        workspace: '@acme/widgets',
      },
    ]),
    title: 'a program for several platforms, each on its runner',
  },
  {
    config: project([
      {
        files: [
          {
            buildScript: 'manual',
            file: 'dist/manual.pdf',
            name: 'widgets-{version}-manual.pdf',
          },
          {
            builder: 'person',
            name: 'widgets-{version}-large.tar.gz',
            pack: ['dist/large'],
          },
        ],
        kind: 'files',
        workspace: '@acme/widgets',
      },
    ]),
    title: 'files from the workflow and by hand in one release',
  },
  {
    config: project(
      [
        {
          kind: 'npm',
          workspace: '@acme/widgets',
        },
        EXTRA_FILES,
      ],
      STAGED_LANES,
    ),
    title: 'an npm package with extra files on its release',
  },
  {
    config: project([
      {
        kind: 'pages',
        outputDirectory: 'dist',
        workspace: '@acme/widgets',
      },
      EXTRA_FILES,
    ]),
    title: 'a Pages site with extra files on its release',
  },
  {
    config: project([
      {
        files: [
          {
            file: 'dist/index.umd.js',
            name: 'widgets.js',
          },
          {
            name: 'widgets-{version}-examples.tar.gz',
            pack: ['examples', 'fixtures', 'LICENSE'],
          },
        ],
        kind: 'files',
        workspace: '@acme/widgets',
      },
    ]),
    title: 'one file under a chosen name, and several packed into one archive',
  },
  {
    config: {
      ...project([EXTRA_FILES], {
        ...OPEN_LANES,
        next: {
          approval: false,
          source: 'release',
        },
      }),
      prerelease: 'next',
    },
    title: 'a prerelease train of files',
  },
];
