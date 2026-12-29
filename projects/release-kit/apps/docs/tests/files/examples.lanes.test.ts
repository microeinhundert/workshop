import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { git } from '@microeinhundert/git/testing';
import { Effect, Struct } from 'effect';

import { branchWith, exampleText, manifest } from '#tests/helpers/example-repository.ts';
import { widgetsAt } from '#tests/helpers/example-world.ts';
import { deploymentAnswers, registryAnswers, tagAnswer } from '#tests/helpers/release-answers.ts';
import { settingsAnswers } from '#tests/helpers/settings-answers.ts';
import { assertExample, type ShownExample } from '#tests/helpers/shown-example.ts';
import { allAnswers, CHANGESET, CHECK, COMMAND_TIMEOUT, deployed, FIRST_CONFIG, legOf, manualRun, movesDistTag, NOTHING_STAGED, PROJECT, RECORDS_DEPLOYMENT, released, releaseOf, WIDGETS } from '#tests/helpers/widgets-world.ts';

/**
 * Where the second Project of the examples has its configuration.
 */
const CLI_CONFIG = 'packages/widgets-cli/release.config.ts';

/**
 * `@acme/widgets-cli`, which has the library among its dependencies.
 */
const CLI = {
  'packages/widgets-cli/package.json': manifest('@acme/widgets-cli', '0.8.0', {
    dependencies: {
      [WIDGETS]: '^1.0.0',
    },
  }),
};

/**
 * The outputs of the pull request check.
 */
const CHECKS: readonly ShownExample[] = [
  {
    args: CHECK,
    before: (root) => {
      return branchWith(root, {
        ...CHANGESET,
        '.github/workflows/release-kit.yml': 'name: an older workflow\n',
      });
    },
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'operate/stale-workflow.txt',
  },
  {
    args: ['plan', ...PROJECT],
    before: (root) => {
      return branchWith(root, {
        'packages/widgets/index.js': "export const SIZES = ['small', 'large'];\n",
      }).pipe(Effect.andThen(git(root, ['tag', '@acme/widgets@1.3.0', 'main'])));
    },
    config: FIRST_CONFIG,
    file: 'operate/uncovered.txt',
    job: 'annotations',
    world: Struct.assign(released(), {
      answers: (commit: string) => {
        return allAnswers(
          settingsAnswers(['widgets/prod']),
          registryAnswers(['1.3.0'], {
            latest: '1.3.0',
          }),
          tagAnswer('@acme/widgets@1.3.0', commit),
          deploymentAnswers([deployed('1.3.0')]),
          {
            'GET /releases': [releaseOf('1.3.0', 1)],
          },
        );
      },
      files: widgetsAt('1.3.0'),
    }),
  },
  {
    args: CHECK,
    before: (root) => {
      return branchWith(root, {
        'packages/parser/index.js': 'export const SEPARATOR = /[,;]/;\n',
      });
    },
    config: 'targets/bundles.config.ts',
    exitCode: 1,
    file: 'targets/bundles.txt',
    world: {
      files: {
        'packages/parser/package.json': manifest('@acme/parser', '1.0.0'),
        'packages/widgets/package.json': manifest(WIDGETS, '1.3.0', {
          devDependencies: {
            '@acme/parser': '^1.0.0',
          },
        }),
      },
    },
  },
  {
    args: CHECK,
    config: 'concepts/follow-on.config.ts',
    configFile: CLI_CONFIG,
    exitCode: 1,
    file: 'concepts/follows-nothing.txt',
    world: {
      files: {
        'packages/widgets-cli/package.json': manifest('@acme/widgets-cli', '0.8.0'),
      },
    },
  },
];

/**
 * The outputs of the lanes beside `prod`.
 */
const LANES: readonly ShownExample[] = [
  {
    args: ['job', 'deploy', ...legOf('prod')],
    config: 'concepts/promotion.config.ts',
    file: 'concepts/sign-off.txt',
    job: 'summary',
    world: {
      answers: (commit) => {
        return allAnswers(
          settingsAnswers(['widgets/prod', 'widgets/staging']),
          registryAnswers(['1.3.0', '1.4.0'], {
            latest: '1.3.0',
            staging: '1.4.0',
          }),
          tagAnswer('@acme/widgets@1.4.0', commit),
          RECORDS_DEPLOYMENT,
          deploymentAnswers([deployed('1.4.0', 'success', 'staging'), deployed('1.3.0')]),
          {
            'GET /releases': [releaseOf('1.4.0', 2)],
          },
        );
      },
      files: widgetsAt('1.4.0'),
      npm: NOTHING_STAGED,
    },
  },
  {
    args: ['deploy', ...PROJECT, '--lane', 'prod', '@acme/widgets@1.4.0'],
    config: 'concepts/promotion.config.ts',
    exitCode: 1,
    file: 'concepts/skipped-lane.txt',
    world: Struct.assign(released('1.3.0'), {
      answers: (commit: string) => {
        return allAnswers(released('1.3.0').answers(commit), deploymentAnswers([deployed('1.3.0')]));
      },
    }),
  },
  {
    args: ['job', 'deploy', ...legOf('partners')],
    config: 'concepts/dispatch.config.ts',
    environment: manualRun('1.3.0', 'partners'),
    file: 'concepts/dispatched.txt',
    job: 'summary',
    world: Struct.assign(released(), {
      npm: Struct.assign(NOTHING_STAGED, movesDistTag('1.3.0', 'partners')),
    }),
  },
];

layer(NodeServices.layer)('The outputs of the pages about checks and lanes', (it) => {
  it.effect.each([...CHECKS, ...LANES])('$file is what release-kit gives', assertExample, COMMAND_TIMEOUT);

  it.effect(
    'a changeset of two Projects is refused',
    () => {
      return Effect.gen(function* () {
        const library = yield* exampleText(FIRST_CONFIG);
        const changeset = yield* exampleText('concepts/shared-sizes.md.txt');

        yield* assertExample({
          args: CHECK,
          before: (root) => {
            return branchWith(root, {
              '.changeset/shared-sizes.md': changeset,
            });
          },
          config: 'concepts/follow-on.config.ts',
          configFile: CLI_CONFIG,
          exitCode: 1,
          file: 'concepts/shared-changeset.txt',
          world: {
            files: Struct.assign(CLI, {
              'packages/widgets/release.config.ts': library,
            }),
          },
        });
      });
    },
    COMMAND_TIMEOUT,
  );
});
