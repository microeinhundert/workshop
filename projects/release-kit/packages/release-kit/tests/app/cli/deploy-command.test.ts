import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Function, Layer, Option } from 'effect';
import { Command } from 'effect/cli';
import { Digest } from 'effect/crypto';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import type { ReleaseConfigInput } from '#src/features/config/model/release-config.ts';
import { GitHubRequestFailed } from '#src/shared/model/github-failures.ts';
import { NpmCommandFailed } from '#src/shared/model/npm-failures.ts';
import { failureTag, refusalTag } from '#tests/helpers/approval-scenario.ts';
import { fakeGitHub } from '#tests/helpers/fake-github.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { distTagsOf, laneHistory, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { factsOf, onMaintainersMachine, PUSH_TO_MAIN, WIDGETS_CONFIG, workflowRun } from '#tests/helpers/release-scenario.ts';
import { checkoutSite, siteRepository } from '#tests/helpers/site-scenario.ts';
import { jobsRunOn } from '#tests/helpers/workflow-jobs.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * `deploy` through the command tree, run on the given arguments.
 */
const deploy = (args: readonly string[]) => {
  return releaseKit(Array.prepend(args, 'deploy'));
};

/**
 * `widgets` with `@acme/widgets` staged into `staging` (approved on npm under the `staging` dist-tag) and promoted to
 * `prod` (under `latest`), which waits for a sign-off.
 */
const CHAINED: ReleaseConfigInput = {
  ...WIDGETS_CONFIG,
  lanes: {
    prod: {
      after: 'staging',
      approval: true,
      source: 'release',
    },
    staging: {
      approval: true,
      source: 'release',
    },
  },
};

layer(Layer.merge(NodeServices.layer, Digest.layerWebCrypto))('release-kit deploy', (it) => {
  it.effect('rolls a lane back with the maintainer’s own logins and records it as a Deployment of the local run', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const before = yield* factsOf(world);

      const exit = yield* deploy(['--config', configFile, '--lane', 'prod', '@acme/widgets@1.2.0']).pipe(onMaintainersMachine(world));
      const deployed = yield* distTagsOf(world);
      const facts = yield* factsOf(world);

      yield* workflowRun(world, configFile, 'run-after');
      const afterRun = yield* distTagsOf(world);
      const history = yield* laneHistory(world, 'prod');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(deployed, {
        latest: '1.2.0',
      });
      const newest = Array.last(facts.deployments);
      assert.deepStrictEqual(
        Option.map(newest, (deployment) => {
          return [deployment.environment, deployment.payload.version, deployment.payload.run, deployment.statuses[0]?.state];
        }),
        Option.some(['widgets/prod', '1.2.0', 'local', 'success']),
      );
      assert.deepStrictEqual(facts.releases, before.releases);
      assert.deepStrictEqual(facts.latest, before.latest);
      assert.deepStrictEqual(afterRun, {
        latest: '1.2.0',
      });
      assert.deepStrictEqual(Array.last(history), Option.some(['1.2.0', 'success']));
    });
  });

  it.effect('marks the Deployment failed, with the reason, when the dist-tag cannot be moved, and deploys on the next try', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const args = ['--config', configFile, '--lane', 'prod', '@acme/widgets@1.2.0'];

      const exit = yield* deploy(args).pipe(
        onMaintainersMachine(world, {
          npm: {
            addDistTag: () => {
              return Effect.fail(
                NpmCommandFailed.make({
                  fix: 'Log in to npm with `npm login`.',
                  message: 'npm refused the dist-tag: you are not logged in.',
                }),
              );
            },
          },
        }),
      );

      const facts = yield* factsOf(world);
      const failed = Array.last(facts.deployments);
      const retried = yield* deploy(args).pipe(onMaintainersMachine(world));
      const history = yield* laneHistory(world, 'prod');

      assert.deepStrictEqual(failureTag(exit), Option.some('NpmCommandFailed'));
      assert.deepStrictEqual(
        Option.flatMap(failed, (deployment) => {
          return Array.head(deployment.statuses);
        }),
        Option.some({
          description: 'Moving the dist-tag latest to 1.2.0 failed: npm refused the dist-tag: you are not logged in.',
          state: 'failure',
        }),
      );
      assert.isTrue(Exit.isSuccess(retried));
      assert.deepStrictEqual(Array.takeRight(history, 2), [
        ['1.2.0', 'failure'],
        ['1.2.0', 'success'],
      ]);
    });
  });

  it.effect('shows a promotion’s sign-off as pending again on the next run after its dist-tag move failed', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0'], CHAINED);

      const exit = yield* deploy(['--config', configFile, '--lane', 'prod', '@acme/widgets@1.2.0']).pipe(
        onMaintainersMachine(world, {
          npm: {
            addDistTag: Function.constant(
              Effect.fail(
                NpmCommandFailed.make({
                  fix: 'Log in to npm with `npm login`.',
                  message: 'npm refused the dist-tag: you are not logged in.',
                }),
              ),
            ),
          },
        }),
      );

      yield* workflowRun(world, configFile, 'run-after');
      const history = yield* laneHistory(world, 'prod');

      assert.deepStrictEqual(failureTag(exit), Option.some('NpmCommandFailed'));
      assert.deepStrictEqual(history, [
        ['1.2.0', 'failure'],
        ['1.2.0', 'pending'],
      ]);
    });
  });

  it.effect('ends with npm’s failure and its fix when the failure status cannot be written either', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);

      const refused = NpmCommandFailed.make({
        fix: 'Log in to npm with `npm login`.',
        message: 'npm refused the dist-tag: you are not logged in.',
      });

      const exit = yield* deploy(['--config', configFile, '--lane', 'prod', '@acme/widgets@1.2.0']).pipe(
        onMaintainersMachine(world, {
          github: {
            createDeploymentStatus: (id, status) => {
              if (status.state !== 'failure') {
                return fakeGitHub(world).createDeploymentStatus(id, status);
              }

              return Effect.fail(
                GitHubRequestFailed.make({
                  fix: 'Check the token.',
                  message: 'GitHub refused the status.',
                }),
              );
            },
          },
          npm: {
            addDistTag: Function.constant(Effect.fail(refused)),
          },
        }),
      );

      assert.deepStrictEqual(Exit.findErrorOption(exit), Option.some(refused));
    });
  });

  it.effect('refuses a version the registry never published, deploying nothing', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      const before = yield* factsOf(world);

      const exit = yield* deploy(['--config', configFile, '--lane', 'prod', '@acme/widgets@1.1.0']).pipe(onMaintainersMachine(world));
      const after = yield* factsOf(world);

      assert.deepStrictEqual(refusalTag(exit), Option.some('PlanRefused'));
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('refuses to roll a Pages site back, which only the release workflow can deploy, deploying nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* siteRepository('1.3.0');
      const world = yield* makeWorld();

      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-1');

      yield* checkoutSite(world, configFile, {
        commit: 'c0ffee0000000000000000000000000000000002',
        version: '1.4.0',
      });

      yield* jobsRunOn(PUSH_TO_MAIN)(world, configFile, 'run-2');
      const before = yield* factsOf(world);
      const exit = yield* deploy(['--config', configFile, '--lane', 'prod', '@acme/site@1.3.0']).pipe(onMaintainersMachine(world));
      const after = yield* factsOf(world);

      assert.deepStrictEqual(refusalTag(exit), Option.some('ApprovalRefused'));
      assert.deepStrictEqual(after, before);
    });
  });
});
