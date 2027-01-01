import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Effect } from 'effect';

import { type BrokenVariant, CHECK_TIMEOUT } from '#tests/helpers/model-check.ts';

/**
 * The check of the model of an npm target's step protocol with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/ReleaseSteps.tla');

layer(NodeServices.layer)('The step protocol model', (it) => {
  it.effect(
    'every reachable state of the design keeps its promises, and releases converge, while no rejection is recorded between the publish guard and the stage',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck('ReleaseSteps.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect.each<BrokenVariant>([
    {
      configuration: 'ReleaseStepsRebuild.cfg',
      exitCode: 12,
      report: 'Invariant OneContentPerVersion is violated',
      title: 'a rebuild with another digest stages other contents for a version npm freed',
    },
    {
      configuration: 'ReleaseStepsRebuildLiveness.cfg',
      exitCode: 13,
      report: 'Temporal property ReleasesConverge was violated',
      title: 'a rebuild with another digest never finishes a version another run staged',
    },
    {
      configuration: 'ReleaseStepsUnserialized.cfg',
      exitCode: 12,
      report: 'Invariant OneReleasePerTag is violated',
      title: 'release jobs outside the release group each draft a GitHub Release on one tag',
    },
    {
      configuration: 'ReleaseStepsUnguarded.cfg',
      exitCode: 12,
      report: 'Invariant RejectedNeverDeployed is violated',
      title: 'a publish without the guard stages a rejected version again',
    },
    {
      configuration: 'ReleaseStepsNoSweep.cfg',
      exitCode: 13,
      report: 'Temporal property ReleasesConverge was violated',
      title: 'without the sweep a draft made after a rejection was recorded stays for ever',
    },
    {
      configuration: 'ReleaseStepsStageGap.cfg',
      exitCode: 12,
      report: 'Invariant RejectedNeverDeployed is violated',
      title: 'the residual: a rejection recorded between the guard’s read and the stage lets the rejected version be staged again',
    },
    {
      configuration: 'ReleaseStepsRejectedStatus.cfg',
      exitCode: 12,
      report: 'Invariant RejectionIsNewestStatus is violated',
      title: 'the limit: a rejection recorded between the deploy job’s second read and its `pending` status is not the Deployment’s newest status',
    },
  ])(
    '$title ($configuration)',
    ({ configuration, exitCode, report }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, exitCode, run.stdout);
        assert.include(run.stdout, report);
      });
    },
    CHECK_TIMEOUT,
  );
});
