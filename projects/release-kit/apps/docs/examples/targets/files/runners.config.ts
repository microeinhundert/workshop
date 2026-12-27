import { defineConfig } from '@microeinhundert/release-kit';

/**
 * The platforms the program is built for, each with the runner that builds it.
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
 * One archive per platform, built on its runner.
 */
const PROGRAMS = PLATFORMS.map(({ name, runsOn }) => {
  return {
    builder: {
      runsOn,
    },
    buildScript: 'compile',
    name: `widgets-{version}-${name}.tar.gz`,
    pack: ['dist/widgets', 'LICENSE'],
  };
});

export default defineConfig({
  lanes: {
    prod: {
      approval: false,
      source: 'release',
    },
  },
  name: 'widgets-cli',
  targets: [
    {
      files: [
        ...PROGRAMS,
        {
          buildScript: 'compile:windows',
          file: 'dist/widgets.exe',
          name: 'widgets-{version}-windows-x64.exe',
        },
      ],
      kind: 'files',
      workspace: '@acme/widgets-cli',
    },
  ],
  verify: {
    workflow: 'ci.yml',
  },
});
