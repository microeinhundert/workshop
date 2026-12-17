import { assert, layer } from '@effect/vitest';
import { Array, ConfigProvider, Effect, Struct } from 'effect';

import { withStatus } from '#src/features/observe/model/deployments.ts';
import { REJECTION_MARKER } from '#src/features/observe/model/rejection.ts';
import { advance, markRejected } from '#src/features/steps/lib/lane-deployment.ts';
import type { Deployment, DeploymentStatus } from '#src/shared/model/github-records.ts';
import { type FakeWorld, makeWorld } from '#tests/helpers/fake-world.ts';
import { factsOf, JOB_ENV } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';
import { inWorld } from '#tests/helpers/world-services.ts';

/**
 * A `prod` Deployment of `@acme/widgets` 1.3.0 without a status yet.
 */
const NEW_DEPLOYMENT: Deployment = {
  environment: 'widgets/prod',
  id: 7,
  payload: {
    handle: '@acme/widgets@1.3.0',
    run: 'run-1',
    target: '@acme/widgets',
    version: '1.3.0',
  },
  ref: 'widgets@1.3.0',
  statuses: [],
};

/**
 * A world holding {@link NEW_DEPLOYMENT} alone.
 */
const deployedWorld = makeWorld((empty) => {
  return Struct.assign(empty, {
    deployments: [NEW_DEPLOYMENT],
  });
});

/**
 * Runs status writes as a job of `run-1` against the world.
 */
const asJob = (world: FakeWorld) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return effect.pipe(inWorld(world, 'run-1'), Effect.provideService(ConfigProvider.ConfigProvider, JOB_ENV));
  };
};

/**
 * The states of the statuses the world holds on its Deployments, newest first.
 */
const writtenStates = Effect.fnUntraced(function* (world: FakeWorld) {
  const facts = yield* factsOf(world);

  return Array.flatMap(facts.deployments, (deployment) => {
    return Array.map(deployment.statuses, Struct.get('state'));
  });
});

layer(SCENARIO_SERVICES)('Lane Deployment statuses', (it) => {
  it.effect('answers with the Deployment as the status it added leaves it', () => {
    return Effect.gen(function* () {
      const world = yield* deployedWorld;

      const moved = yield* advance(NEW_DEPLOYMENT, 'in_progress', 'Moving.').pipe(asJob(world));

      assert.deepStrictEqual(moved, {
        ...NEW_DEPLOYMENT,
        statuses: [
          {
            description: 'Moving.',
            state: 'in_progress',
          },
        ],
      });
    });
  });

  it.effect('judges each write of a chain against the Deployment the write before left', () => {
    return Effect.gen(function* () {
      const world = yield* deployedWorld;

      /**
       * Five writes in a row, each on the Deployment the one before returned.
       */
      const chained = Effect.gen(function* () {
        const moving = yield* advance(NEW_DEPLOYMENT, 'in_progress', 'Moving.');
        const waiting = yield* advance(moving, 'pending', 'Waiting.');
        const again = yield* advance(waiting, 'in_progress', 'Moving again.');
        const done = yield* advance(again, 'success', 'Done.');

        return yield* advance(done, 'failure', 'Failed after all.');
      });

      const left = yield* chained.pipe(asJob(world));
      const written = yield* writtenStates(world);

      assert.deepStrictEqual(written, ['success', 'in_progress']);
      assert.deepStrictEqual(Array.map(left.statuses, Struct.get('state')), ['success', 'in_progress']);
    });
  });

  it.effect('records a rejection on an open Deployment as a failure carrying the marker', () => {
    return Effect.gen(function* () {
      const world = yield* deployedWorld;

      const rejected = yield* markRejected(NEW_DEPLOYMENT).pipe(asJob(world));
      const written = yield* writtenStates(world);

      assert.deepStrictEqual(rejected.statuses, [
        {
          description: REJECTION_MARKER,
          state: 'failure',
        },
      ]);
      assert.deepStrictEqual(written, ['failure']);
    });
  });

  it.effect.each<Pick<DeploymentStatus, 'state'>>([
    {
      state: 'success',
    },
    {
      state: 'inactive',
    },
  ])('records no rejection on a Deployment at $state, writing nothing', ({ state }) => {
    return Effect.gen(function* () {
      const world = yield* deployedWorld;

      const closed = withStatus(NEW_DEPLOYMENT, {
        description: 'Closed.',
        state,
      });

      const kept = yield* markRejected(closed).pipe(asJob(world));
      const written = yield* writtenStates(world);

      assert.deepStrictEqual(kept, closed);
      assert.deepStrictEqual(written, []);
    });
  });

  it.effect('answers with the Deployment unchanged where the status does not move it, writing nothing', () => {
    return Effect.gen(function* () {
      const world = yield* deployedWorld;

      const kept = yield* advance(NEW_DEPLOYMENT, 'queued', 'Queued.').pipe(asJob(world));
      const written = yield* writtenStates(world);

      assert.deepStrictEqual(kept, NEW_DEPLOYMENT);
      assert.deepStrictEqual(written, []);
    });
  });
});
