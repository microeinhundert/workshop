import { assert, layer } from '@effect/vitest';
import { Effect, Option } from 'effect';

import { failureTag } from '#tests/helpers/approval-scenario.ts';
import { makeWorld } from '#tests/helpers/fake-world.ts';
import { moveByHand, releasedWorld } from '#tests/helpers/lane-scenario.ts';
import { factsOf, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

layer(SCENARIO_SERVICES)('Observe: malformed versions', (it) => {
  it.effect('fails a run whose manifest version is no semver version as malformed, writing nothing', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.x');
      const world = yield* makeWorld();
      const before = yield* factsOf(world);

      const exit = yield* workflowRun(world, configFile, 'run-1');
      const after = yield* factsOf(world);

      assert.deepStrictEqual(failureTag(exit), Option.some('VersionMalformed'));
      assert.deepStrictEqual(after, before);
    });
  });

  it.effect('fails a run whose dist-tag points at no semver version as malformed, rather than ordering it somewhere', () => {
    return Effect.gen(function* () {
      const { configFile, world } = yield* releasedWorld(['1.2.0', '1.3.0']);
      yield* moveByHand(world, 'latest', 'nightly');
      const before = yield* factsOf(world);

      const exit = yield* workflowRun(world, configFile, 'run-malformed');
      const after = yield* factsOf(world);

      assert.deepStrictEqual(failureTag(exit), Option.some('VersionMalformed'));
      assert.deepStrictEqual(after, before);
    });
  });
});
