import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { CHECK_TIMEOUT, modelCheck } from '#tests/helpers/model-check.ts';

/**
 * The model of concurrent claims of places in one generation group.
 */
const MODEL = 'GroupClaim.tla';

layer(NodeServices.layer)('The group claim model', (it) => {
  it.effect(
    'every interleaving of three claims on a group of two places leaves at most two live members and a full answer only at the cap',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GroupClaim.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect(
    'a claim that counts the members and inserts its own as two statements lets two claims fill the last place (the count and the insert are one statement)',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'GroupClaimBuggyCountThenInsert.cfg');

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, 'Invariant CapHolds is violated');
      });
    },
    CHECK_TIMEOUT,
  );
});
