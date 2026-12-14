import { assert, layer } from '@effect/vitest';
import { Effect, Exit, Record, Ref, Struct } from 'effect';

import { pendingWorld, widgetsChangeset } from '#tests/helpers/release-pr-scenario.ts';
import { factsOf, summaryOf, widgetsRepository, workflowRun } from '#tests/helpers/release-scenario.ts';
import { SCENARIO_SERVICES } from '#tests/helpers/workflow-jobs.ts';

layer(SCENARIO_SERVICES)('Release stages while changesets are pending', (it) => {
  it.effect('stages nothing of a manifest version whose workspace a pending changeset bumps, and says so in the summary', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* pendingWorld([widgetsChangeset('quick-fix', 'patch', 'Widgets fold faster.')]);

      const exit = yield* workflowRun(world, configFile, 'run-1');
      const facts = yield* factsOf(world);
      const summary = yield* summaryOf(world, 'run-1');

      assert.isTrue(Exit.isSuccess(exit));
      assert.isTrue(Record.isEmptyRecord(facts.registry));
      assert.include(summary, '@acme/widgets 1.3.0 is not released while pending changesets bump @acme/widgets: the release pull request versions them, and merging it releases the new version.');
    });
  });

  it.effect('stages the version once the release pull request consumed the changesets', () => {
    return Effect.gen(function* () {
      const configFile = yield* widgetsRepository('1.3.0');
      const world = yield* pendingWorld([widgetsChangeset('quick-fix', 'patch', 'Widgets fold faster.')]);
      yield* workflowRun(world, configFile, 'run-1');

      yield* Ref.update(world.state, (state) => {
        return Struct.assign(state, {
          changesets: [],
        });
      });
      const exit = yield* workflowRun(world, configFile, 'run-2');
      const facts = yield* factsOf(world);

      assert.isTrue(Exit.isSuccess(exit));
      assert.isTrue(Record.has(facts.registry, '@acme/widgets'));
    });
  });
});
