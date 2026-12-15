import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { CHECK_TIMEOUT, modelCheck } from '#tests/helpers/model-check.ts';

/**
 * The model of a user's erasure against the work they have at the same time.
 */
const MODEL = 'Erasure.tla';

/**
 * A configuration that pins a design the erasure does not follow or a trace it accepts, and the invariant it breaks.
 */
interface BrokenInvariant {
  readonly configuration: string;
  readonly invariant: string;
  readonly title: string;
}

layer(NodeServices.layer)('The erasure model', (it) => {
  it.effect(
    'the decision of the batch erases the records, deletes nothing it refuses, loses no paid claim and is not blocked by an aged claim',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'Erasure.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect.each<BrokenInvariant>([
    {
      configuration: 'ErasureAccepted.cfg',
      invariant: 'FilesGoneMeansNoDraft',
      title: 'a draft made after the decision loses its uploads when the files go',
    },
    {
      configuration: 'ErasureAcceptedKey.cfg',
      invariant: 'KeyStaysGone',
      title: 'a key saved again after the batch survives an erased answer',
    },
    {
      configuration: 'ErasureCheck.cfg',
      invariant: 'RefusedMeansKept',
      title: 'asking again whether recent work exists refuses after the batch deleted the records',
    },
    {
      configuration: 'ErasureRecords.cfg',
      invariant: 'RefusedMeansKept',
      title: 'asking whether any record is left refuses after the batch deleted the records',
    },
    {
      configuration: 'ErasureGroupIgnored.cfg',
      invariant: 'NothingPaidLost',
      title: 'a group claim without a time that the guard does not count is deleted without its generation',
    },
    {
      configuration: 'ErasureGroupStuck.cfg',
      invariant: 'AgedClaimNotBlocking',
      title: 'a group claim without a time that the guard counts blocks the erasure however old it gets',
    },
  ])(
    '$title',
    ({ configuration, invariant }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, configuration);

        assert.strictEqual(run.exitCode, 12, run.stdout);
        assert.include(run.stdout, `Invariant ${invariant} is violated`);
      });
    },
    CHECK_TIMEOUT,
  );
});
