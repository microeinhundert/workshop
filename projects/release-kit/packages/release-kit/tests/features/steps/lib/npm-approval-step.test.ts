import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Option, Record, Ref, Struct } from 'effect';

import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { awaitApproval } from '#src/features/steps/lib/npm-approval-step.ts';
import type { Deployment } from '#src/shared/model/github-records.ts';
import { registryStatus, stagedWorld } from '#tests/helpers/approval-scenario.ts';
import type { FakeWorld, World } from '#tests/helpers/fake-world.ts';
import { WAITING } from '#tests/helpers/observed-widgets.ts';
import { decodedConfig } from '#tests/helpers/release-config-files.ts';
import { factsOf, JOB_ENV, WIDGETS_CONFIG, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * The Deployment a maintainer's `reject` made for `@acme/widgets` 1.3.0 while the staging run was between its probe
 * and its own Deployment: older than the run's, and carrying only the rejection.
 */
const RACED_REJECTION: Deployment = {
  environment: 'widgets/prod',
  id: 1,
  payload: {
    handle: '@acme/widgets@1.3.0',
    run: 'local',
    target: '@acme/widgets',
    version: '1.3.0',
  },
  ref: 'widgets@1.3.0',
  statuses: [
    {
      description: REJECTION_MARKER,
      state: 'failure',
    },
  ],
};

/**
 * A world where `run-1` staged `@acme/widgets` 1.3.0 and made its own Deployment after a maintainer's `reject` raced
 * it: the rejection sits on an older Deployment, and the npm staging, the tag and the draft are left.
 */
const racedWorld = Effect.fnUntraced(function* () {
  const staged = yield* stagedWorld();

  yield* Ref.update(staged.world.state, (state): World => {
    return Struct.assign(state, {
      deployments: Array.prepend(state.deployments, RACED_REJECTION),
    });
  });

  return staged;
});

/**
 * The statuses of the run's own Deployment of 1.3.0, by state.
 */
const runStatuses = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  const own = Array.filter(facts.deployments, (deployment) => {
    return deployment.id !== RACED_REJECTION.id;
  });

  return Array.map(own, (deployment) => {
    return Array.map(deployment.statuses, Struct.get('state'));
  });
});

layer(SCENARIO_SERVICES)('Deploy step', (it) => {
  it.effect('reads a rejection from an older Deployment of the version, and rejects the npm staging and deletes the draft', () => {
    return Effect.gen(function* () {
      const { world } = yield* racedWorld();
      const config = yield* decodedConfig(WIDGETS_CONFIG);

      yield* awaitApproval(config, WAITING).pipe(inWorld(world, 'run-1'), Effect.provideService(ConfigProvider.ConfigProvider, JOB_ENV));
      const facts = yield* factsOf(world);
      const status = yield* registryStatus(world);
      const statuses = yield* runStatuses(world);

      assert.deepStrictEqual(facts.releases, []);
      assert.deepStrictEqual(status, Option.none());
      assert.deepStrictEqual(statuses, [['pending']]);
    });
  });

  it.effect('the next run sweeps what a raced rejection left: the npm staging and the draft, keeping the tag', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* racedWorld();

      yield* workflowRun(world, configFile, 'run-2');
      const facts = yield* factsOf(world);
      const status = yield* registryStatus(world);

      assert.deepStrictEqual(facts.releases, []);
      assert.deepStrictEqual(status, Option.none());
      assert.deepStrictEqual(Record.keys(facts.tags), ['widgets@1.3.0']);
    });
  });
});
