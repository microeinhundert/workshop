import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { plannedMatrices } from '#src/features/steps/lib/plan-job.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { jobToken } from '#tests/helpers/job-token.ts';
import { pushRun, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { shippedJob, shippedJobs } from '#tests/helpers/shipped-jobs.ts';
import { inJob, SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

layer(SCENARIO_SERVICES)('The plan job', (it) => {
  it.effect('hands the later jobs no publish leg for a version awaiting approval, which only a plan seeing drafts tells', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* makeWorld();
      yield* workflowRun(world, configFile, 'run-1');

      const seeing = yield* plannedMatrices(pushRun(configFile)).pipe(inJob(world, 'run-2'));

      const publish = yield* Effect.flatMap(shippedJobs(), (jobs) => {
        return shippedJob(jobs, 'publish');
      });

      const blind = yield* plannedMatrices(pushRun(configFile)).pipe(inJob(world, 'run-2', jobToken(world, publish)));

      assert.deepStrictEqual(seeing.matrices, {
        deploy: [
          {
            lane: 'prod',
            target: '@acme/widgets',
          },
        ],
        pages: [],
        publish: [],
        releases: false,
        releaseSecret: '',
      });
      assert.isTrue(blind.matrices.releases);
    });
  });
});
