import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Path, Struct } from 'effect';
import { Command } from 'effect/cli';
import { TestConsole } from 'effect/testing';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { GitHubRefused, GitHubRequestFailed, GitHubUnanswered } from '#src/shared/model/github-failures.ts';
import { releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { JOB_ENV, repositoryWith, runPlan } from '#tests/helpers/plan-command-run.ts';
import { VALID_CONFIG } from '#tests/helpers/release-config-files.ts';
import { onMaintainersMachine } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { withWorldPlatforms } from '#tests/helpers/world-services.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * The refusal of a token that may not read Deployments, as GitHub answers it.
 */
const deploymentsRefused = () => {
  return Effect.fail(
    GitHubRequestFailed.make({
      fix: 'Use a GitHub token with `Deployments: read` access to the repository.',
      message: 'GitHub answered 403: Resource not accessible by integration, listing the Deployments of widgets/prod.',
      reason: GitHubRefused.make({
        status: 403,
      }),
    }),
  );
};

/**
 * A GitHub that did not answer after the retries: no refusal, so the Deployments are not left unread.
 */
const deploymentsUnanswered = () => {
  return Effect.fail(
    GitHubRequestFailed.make({
      fix: 'Rerun the job once GitHub answers again.',
      message: 'GitHub answered 503, listing the Deployments of widgets/prod; GitHub still did not answer after up to 4 tries.',
      reason: GitHubUnanswered.make({}),
    }),
  );
};

// A test console per case, so each reads only what its own run printed.
layer(SCENARIO_SERVICES, {
  buildPerTest: true,
})('release-kit status, Deployments the token may not read', (it) => {
  it.effect('reports each lane’s intended release and awaiting versions as unconfirmed, and still the dist-tag and the settings', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(
        withWorldPlatforms(world, {
          github: {
            deployments: deploymentsRefused,
          },
        }),
        onMaintainersMachine(world),
      );

      const lines = yield* TestConsole.logLines;
      const printed = Array.join(Array.map(lines, String), '\n');

      assert.isTrue(Exit.isSuccess(exit));
      assert.include(
        printed,
        'release-kit could not read the Deployments, so it reports the intended releases and the versions awaiting approval as unconfirmed: GitHub answered 403: Resource not accessible by integration, listing the Deployments of widgets/prod. Use a GitHub token with `Deployments: read` access to the repository.',
      );
      assert.include(printed, '- `prod` (dist-tag `latest`): intended unconfirmed, current 1.3.0, awaiting approval unconfirmed');
      assert.include(printed, '### Settings');
    });
  });

  it.effect('fails where GitHub did not answer, since only a refusal leaves the Deployments unread', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);

      const exit = yield* releaseKit(['status', '--config', configFile]).pipe(
        withWorldPlatforms(world, {
          github: {
            deployments: deploymentsUnanswered,
          },
        }),
        onMaintainersMachine(world),
      );

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(exit), Struct.get('_tag')), Option.some('GitHubRequestFailed'));
    });
  });

  it.effect('leaves the plan job failing, since it decides on the rejections the Deployments record', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const root = yield* repositoryWith(VALID_CONFIG);

      const run = yield* runPlan(
        path.join(root, 'release.config.ts'),
        {
          ...JOB_ENV,
          GITHUB_EVENT_NAME: 'push',
          GITHUB_REF_NAME: 'main',
        },
        {
          command: ['job', 'plan'],
          overrides: {
            github: {
              deployments: deploymentsRefused,
            },
          },
        },
      );

      assert.deepStrictEqual(Option.map(Exit.findErrorOption(run.exit), Struct.get('_tag')), Option.some('GitHubRequestFailed'));
    });
  });
});
