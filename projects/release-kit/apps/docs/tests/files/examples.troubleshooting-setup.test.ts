import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { writeFiles } from '@microeinhundert/test-kit';
import { Effect, Struct } from 'effect';

import { branchWith, manifest } from '#tests/helpers/example-repository.ts';
import { widgetsAt } from '#tests/helpers/example-world.ts';
import { assertExample, brokenConfig, type ShownExample } from '#tests/helpers/shown-example.ts';
import { CHANGESET, CHECK, COMMAND_TIMEOUT, FIRST_CONFIG, NOTHING_STAGED, PLAN, PROJECT, releasing, WIDGETS } from '#tests/helpers/widgets-world.ts';

/**
 * Where the repository keeps the workflow release-kit ships.
 */
const SHIPPED_WORKFLOW = '.github/workflows/release-kit.yml';

/**
 * Leaves the repository with the workflow of another version.
 */
const olderWorkflow = (root: string) => {
  return writeFiles(root, {
    [SHIPPED_WORKFLOW]: 'name: an older workflow\n',
  });
};

/**
 * The messages about the set-up and the changesets.
 */
const SET_UP: readonly ShownExample[] = [
  {
    args: CHECK,
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/commonjs.txt',
    world: {
      files: {
        'package.json': {
          name: 'acme',
          type: 'commonjs',
          workspaces: ['packages/*'],
        },
      },
    },
  },
  {
    args: CHECK,
    before: (root) => {
      return git(root, ['rm', '--quiet', SHIPPED_WORKFLOW]);
    },
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/no-workflow.txt',
  },
  {
    args: PLAN,
    before: olderWorkflow,
    config: FIRST_CONFIG,
    environment: {
      RELEASE_KIT_WORKFLOW: SHIPPED_WORKFLOW,
    },
    exitCode: 1,
    file: 'troubleshooting/stale-workflow.txt',
    job: 'log',
  },
  {
    args: PLAN,
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/other-repository.txt',
    job: 'log',
    world: {
      files: {
        'packages/widgets/package.json': manifest(WIDGETS, '1.3.0', {
          repository: {
            type: 'git',
            url: 'git+https://github.com/acme/old-widgets.git',
          },
        }),
      },
    },
  },
  {
    args: ['status', ...PROJECT],
    config: FIRST_CONFIG,
    environment: {
      GITHUB_REPOSITORY: undefined,
    },
    exitCode: 1,
    file: 'troubleshooting/no-repository.txt',
  },
  {
    args: PLAN,
    config: FIRST_CONFIG,
    environment: {
      GITHUB_EVENT_NAME: 'pull_request',
    },
    exitCode: 1,
    file: 'troubleshooting/pull-request-event.txt',
    job: 'log',
    world: releasing,
  },
  {
    args: CHECK,
    before: (root) => {
      return branchWith(root, {
        '.changeset/old-tools.md': "---\n'@acme/tools': patch\n---\n\nThe tools start faster.\n",
      });
    },
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/unshipped-package.txt',
    world: {
      files: {
        'packages/tools/package.json': manifest('@acme/tools', '1.0.0'),
      },
    },
  },
  {
    args: CHECK,
    before: (root) => {
      return branchWith(root, {
        '.changeset/pre.json': '{ "mode": "pre", "tag": "next", "initialVersions": {}, "changesets": [] }\n',
      });
    },
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'troubleshooting/pre-mode.txt',
  },
  {
    args: PLAN,
    config: 'concepts/prerelease.config.ts',
    exitCode: 1,
    file: 'troubleshooting/no-stable-version.txt',
    job: 'log',
    world: {
      files: Struct.assign(widgetsAt('0.1.0'), CHANGESET),
      npm: NOTHING_STAGED,
    },
  },
];

layer(NodeServices.layer)('The messages about the set-up in the troubleshooting guide', (it) => {
  it.effect.each(SET_UP)('$file is what a wrong set-up gives', assertExample, COMMAND_TIMEOUT);

  it.effect.each([
    {
      config: FIRST_CONFIG,
      file: 'troubleshooting/unknown-key.txt',
      from: 'approval: true',
      to: 'aproval: true',
    },
    {
      config: FIRST_CONFIG,
      file: 'troubleshooting/unknown-workspace.txt',
      from: "workspace: '@acme/widgets'",
      to: "workspace: '@acme/widget'",
    },
    { config: 'targets/files/runners.config.ts', file: 'troubleshooting/windows-runner.txt', from: "'macos-26-intel'", to: "'windows-latest'" },
  ])(
    '$file is what a wrong configuration gives',
    ({ config, file, from, to }) => {
      return Effect.gen(function* () {
        const broken = yield* brokenConfig(config, from, to);

        yield* assertExample({
          args: CHECK,
          config,
          exitCode: 1,
          file,
          world: {
            files: {
              'release.config.ts': broken,
            },
          },
        });
      });
    },
    COMMAND_TIMEOUT,
  );
});
