import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option } from 'effect';
import { Command } from 'effect/cli';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { refusalTag } from '#tests/helpers/approval-scenario.ts';
import { distTagsOf, laneHistory, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { factsOf, onMaintainersMachine, workflowRun } from '#tests/helpers/release-scenario.ts';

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

layer(NodeServices.layer)('release-kit deploy', (it) => {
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
});
