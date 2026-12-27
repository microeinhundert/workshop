import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { type BrokenVariant, CHECK_TIMEOUT, modelCheck } from '#tests/helpers/model-check.ts';

/**
 * The model of a release of files and its gate.
 */
const MODEL = 'ReleaseFiles.tla';

layer(NodeServices.layer)('The model of files and their gate', (it) => {
  it.effect(
    'every reachable state of the design keeps its promises, and every version settles, while nobody deletes a file as its draft is published',
    () => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, 'ReleaseFiles.cfg');

        assert.strictEqual(run.exitCode, 0, run.stdout);
        assert.include(run.stdout, 'No error has been found');
      });
    },
    CHECK_TIMEOUT,
  );

  it.effect.each<BrokenVariant>([
    {
      configuration: 'ReleaseFilesByName.cfg',
      exitCode: 12,
      report: 'Invariant PublishedWhole is violated',
      title: 'a gate that counts files by name publishes a half-uploaded one',
    },
    {
      configuration: 'ReleaseFilesNoReread.cfg',
      exitCode: 12,
      report: 'Invariant PublishedWhole is violated',
      title: 'a deploy job that does not read the draft again publishes it without a file deleted since its plan',
    },
    {
      configuration: 'ReleaseFilesRejectOutside.cfg',
      exitCode: 12,
      report: 'Invariant RejectedNeverPublished is violated',
      title: 'a rejection recorded outside the lane group lands on a version being published',
    },
    {
      configuration: 'ReleaseFilesLateDeployment.cfg',
      exitCode: 12,
      report: 'Invariant PublishedIsKnown is violated',
      title: 'a Deployment made after the publication leaves a published version no later run knows',
    },
    {
      configuration: 'ReleaseFilesLatestBySuccess.cfg',
      exitCode: 12,
      report: 'Invariant LatestIsNewest is violated',
      title: 'an older version takes the latest badge from a newer one published but not yet recorded',
    },
    {
      configuration: 'ReleaseFilesUnserialized.cfg',
      exitCode: 12,
      report: 'Invariant OneReleasePerTag is violated',
      title: 'release jobs outside the release group each draft a GitHub Release on one tag',
    },
    {
      configuration: 'ReleaseFilesHalfKept.cfg',
      exitCode: 13,
      report: 'Temporal property FilesConverge was violated',
      title: 'a half-uploaded file that is not replaced keeps its version from ever being released',
    },
    {
      configuration: 'ReleaseFilesPublishGap.cfg',
      exitCode: 12,
      report: 'Invariant PublishedWhole is violated',
      title: 'the residual: a file deleted between the last read of the draft and its publication is missing from the published release',
    },
  ])(
    '$title ($configuration)',
    ({ configuration, exitCode, report }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(MODEL, configuration);

        assert.strictEqual(run.exitCode, exitCode, run.stdout);
        assert.include(run.stdout, report);
      });
    },
    CHECK_TIMEOUT,
  );
});
