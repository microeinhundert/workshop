import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { CHECK_TIMEOUT, modelCheck } from '#tests/helpers/model-check.ts';

/**
 * The model of the saved summary of one generation group.
 */
const MODEL = 'GroupSummary.tla';

layer(NodeServices.layer)('The group summary model', (it) => {
  it.effect(
    'every interleaving of three changes to a group’s members, each followed by its projection, leaves the summary the members project to',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GroupSummary.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a projection that saves once lets the one that read the members first save last (the save is checked against the members)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GroupSummaryBuggyLastWriter.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant SummaryCurrent is violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
