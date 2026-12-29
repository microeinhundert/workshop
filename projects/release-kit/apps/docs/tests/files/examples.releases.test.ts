import { NodeServices } from '@effect/platform-node';
import { layer } from '@effect/vitest';
import { Struct } from 'effect';

import { settingsAnswers } from '#tests/helpers/settings-answers.ts';
import { assertExample, type ShownExample } from '#tests/helpers/shown-example.ts';
import { allAnswers, awaiting, COMMAND_TIMEOUT, FIRST_CONFIG, legOf, manualRun, movesDistTag, NOTHING_STAGED, PLAN, PROJECT, released, releasing } from '#tests/helpers/widgets-world.ts';

/**
 * The outputs of a first release and of the days after it.
 */
const RELEASES: readonly ShownExample[] = [
  {
    args: ['status', ...PROJECT],
    config: FIRST_CONFIG,
    file: 'first-release/status.txt',
    world: awaiting,
  },
  {
    args: ['setup', ...PROJECT],
    config: FIRST_CONFIG,
    file: 'first-release/setup.txt',
  },
  {
    args: ['setup', ...PROJECT],
    config: FIRST_CONFIG,
    file: 'operate/setup-again.txt',
    world: {
      answers: () => {
        return settingsAnswers(['widgets/prod']);
      },
    },
  },
  {
    args: ['job', 'release', ...PROJECT, '--artifacts', 'out'],
    config: FIRST_CONFIG,
    file: 'first-release/awaiting-approval.txt',
    job: 'summary',
    world: awaiting,
  },
  {
    args: ['reject', ...PROJECT, '@acme/widgets@1.4.0'],
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'operate/reject-published.txt',
    world: released(),
  },
  {
    args: ['deploy', ...PROJECT, '--lane', 'prod', '@acme/widgets@1.2.0'],
    config: FIRST_CONFIG,
    exitCode: 1,
    file: 'operate/unpublished.txt',
    world: released(),
  },
  {
    args: ['job', 'deploy', ...legOf('prod')],
    config: FIRST_CONFIG,
    environment: manualRun('1.3.0', 'prod'),
    file: 'operate/rolled-back.txt',
    job: 'summary',
    world: Struct.assign(released(), {
      npm: Struct.assign(NOTHING_STAGED, movesDistTag('1.3.0', 'latest')),
    }),
  },
  {
    args: ['job', 'deploy', ...legOf('prod')],
    config: FIRST_CONFIG,
    file: 'operate/drift.txt',
    job: 'summary',
    world: Struct.assign(released('1.3.0'), {
      npm: Struct.assign(NOTHING_STAGED, movesDistTag('1.4.0', 'latest')),
    }),
  },
  {
    args: ['status', ...PROJECT],
    config: FIRST_CONFIG,
    file: 'operate/settings-changed.txt',
    world: Struct.assign(released(), {
      answers: (commit: string) => {
        return allAnswers(released().answers(commit), {
          'GET /immutable-releases': {
            enabled: false,
          },
        });
      },
    }),
  },
  {
    args: PLAN,
    config: FIRST_CONFIG,
    environment: {
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      RELEASE_KIT_DRY_RUN: 'true',
    },
    file: 'operate/dry-run.txt',
    job: 'summary',
    world: releasing,
  },
  {
    args: ['job', 'deploy', ...legOf('prod')],
    config: FIRST_CONFIG,
    environment: {
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      RELEASE_KIT_REJECT: '@acme/widgets@1.4.0',
    },
    file: 'operate/given-up.txt',
    job: 'summary',
    world: Struct.assign(awaiting, {
      npm: NOTHING_STAGED,
    }),
  },
];

layer(NodeServices.layer)('The outputs of the pages about a release', (it) => {
  it.effect.each(RELEASES)('$file is what release-kit gives', assertExample, COMMAND_TIMEOUT);
});
