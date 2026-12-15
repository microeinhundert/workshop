import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { CHECK_TIMEOUT, modelCheck } from '#tests/helpers/model-check.ts';

/**
 * The model of the creation and revision submission protocol.
 */
const MODEL = 'CompositionFlow.tla';

/**
 * A configuration that weakens one guard of the design, and the invariant it breaks.
 */
interface WeakenedGuard {
  readonly configuration: string;
  readonly invariant: string;
  readonly title: string;
}

layer(NodeServices.layer)('The composition submission model', (it) => {
  it.effect(
    'a new draft or a child of a ready version, claimed once, never submits an incomplete, unauthorized or stale plan and is never charged twice',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'CompositionFlow.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect.each<WeakenedGuard>([
    {
      configuration: 'CompositionFlowUnchecked.cfg',
      invariant: 'CompletePlanBeforeSubmission',
      title: 'omitting the catalog check submits a plan that is not complete',
    },
    {
      configuration: 'CompositionFlowEarly.cfg',
      invariant: 'NoUnauthorizedGeneration',
      title: 'checking a hold only at preparation lets a held plan generate',
    },
    {
      configuration: 'CompositionFlowStale.cfg',
      invariant: 'NoStaleSubmission',
      title: 'accepting a plan changed after preparation submits a stale plan',
    },
    {
      configuration: 'CompositionFlowParent.cfg',
      invariant: 'RevisionIsolation',
      title: 'accepting the inherited plan of a child writes through to its parent',
    },
    {
      configuration: 'CompositionFlowReplay.cfg',
      invariant: 'NoDoubleCharge',
      title: 'letting a duplicate send again charges twice',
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
