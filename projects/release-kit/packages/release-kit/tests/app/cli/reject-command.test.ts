import { assert, layer } from '@effect/vitest';
import { Array, Effect, Exit, Option, Record, Struct } from 'effect';
import { Command } from 'effect/cli';

import { releaseKitCommand } from '#src/app/cli/release-kit-command.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { failureTag, registryStatus, stagedWorld } from '#tests/helpers/approval-scenario.ts';
import { approveOnNpm, factsOf, onMaintainersMachine, summaryOf, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

/**
 * release-kit's command tree, run on the given arguments.
 */
const releaseKit = Command.runWith(releaseKitCommand, {
  version: '0.0.0',
});

/**
 * `reject` through the command tree, run on the given arguments.
 */
const reject = (args: readonly string[]) => {
  return releaseKit(Array.prepend(args, 'reject'));
};

layer(SCENARIO_SERVICES)('release-kit reject', (it) => {
  it.effect('rejects the staging on npm, records the rejection and deletes the draft, keeping the tag, and the version is never staged again', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();

      const exit = yield* reject(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));
      yield* workflowRun(world, configFile, 'run-2');
      const status = yield* registryStatus(world);
      const facts = yield* factsOf(world);
      const summary = yield* summaryOf(world, 'run-2');

      assert.isTrue(Exit.isSuccess(exit));
      assert.deepStrictEqual(status, Option.none());
      assert.deepStrictEqual(facts.releases, []);
      assert.isTrue(Record.has(facts.tags, 'widgets@1.3.0'));
      assert.deepStrictEqual(
        Array.map(facts.deployments, (deployment) => {
          return Array.map(deployment.statuses, Struct.pick(['description', 'state']));
        }),
        [
          [
            {
              description: REJECTION_MARKER,
              state: 'failure',
            },
            {
              description: 'Awaiting approval on npm.',
              state: 'pending',
            },
          ],
        ],
      );
      assert.include(summary, '- @acme/widgets 1.3.0 was rejected, so it is never staged again.');
    });
  });

  it.effect('refuses a version already published, which no rejection undoes', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* stagedWorld();
      yield* approveOnNpm(world, '1.3.0');

      const exit = yield* reject(['--config', configFile, '@acme/widgets@1.3.0']).pipe(onMaintainersMachine(world));
      const status = yield* registryStatus(world);
      const facts = yield* factsOf(world);

      assert.deepStrictEqual(failureTag(exit), Option.some('ApprovalRefused'));
      assert.deepStrictEqual(status, Option.some('published'));
      assert.lengthOf(facts.releases, 1);
    });
  });
});
