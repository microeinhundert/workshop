import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { modelCheckOf } from '@microeinhundert/test-kit/model-checks';
import { Effect } from 'effect';

import { type BrokenVariant, CHECK_TIMEOUT } from '#tests/helpers/model-check.ts';

/**
 * The check of the model of a release of files and its gate with one of its configurations.
 */
const modelCheck = modelCheckOf(import.meta.dirname, '../../../../tooling/models/ReleaseFiles.tla');

layer(NodeServices.layer)('The model of files and their gate', (it) => {
  it.effect.each([
    {
      configuration: 'ReleaseFiles.cfg',
      title: 'with a person who attaches one of the files and a run or an attach cut off',
    },
    {
      configuration: 'ReleaseFilesDeleted.cfg',
      title: 'with a person who attaches one of the files and a file deleted from a draft',
    },
    {
      configuration: 'ReleaseFilesByWorkflow.cfg',
      title: 'where the workflow attaches every file, with two cuts and a deleted file',
    },
    {
      configuration: 'ReleaseFilesNpm.cfg',
      title: 'beside an npm target, with two versions (promises alone)',
    },
    {
      configuration: 'ReleaseFilesNpmCut.cfg',
      title: 'beside an npm target, with one version, two cuts and a deleted file',
    },
    {
      configuration: 'ReleaseFilesRemoved.cfg',
      title: 'where the files target is removed beside npm, with one version',
    },
    {
      configuration: 'ReleaseFilesRemovedLater.cfg',
      title: 'where it is removed beside npm, with two versions (promises alone)',
    },
  ])(
    'every reachable state of the design keeps its promises, and every version settles, $title ($configuration)',
    ({ configuration }) => {
      return Effect.gen(function* () {
        const run = yield* modelCheck(configuration);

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
      configuration: 'ReleaseFilesReplaced.cfg',
      exitCode: 12,
      report: 'Invariant PublishedWhole is violated',
      title: 'an attach that replaces a whole file takes it from under its publication',
    },
    {
      configuration: 'ReleaseFilesForgotten.cfg',
      exitCode: 12,
      report: 'Invariant NoneForgotten is violated',
      title: 'a deploy job that does not read an incomplete draft again leaves the last file attached meanwhile to nobody',
    },
    {
      configuration: 'ReleaseFilesNpmUnasked.cfg',
      exitCode: 12,
      report: 'Invariant ReleasedOnlyOnNpm is violated',
      title: 'a gate that does not ask npm publishes the release of a version that is only staged',
    },
    {
      configuration: 'ReleaseFilesNpmPublishesDraft.cfg',
      exitCode: 12,
      report: 'Invariant PublishedWhole is violated',
      title: 'an npm approval that publishes the draft itself publishes it without the file of a person',
    },
    {
      configuration: 'ReleaseFilesNpmLeftOpen.cfg',
      exitCode: 13,
      report: 'Temporal property FilesConverge was violated',
      title: 'an npm rejection that leaves the Deployment of the files open has them wait for ever',
    },
    {
      configuration: 'ReleaseFilesNpmReopened.cfg',
      exitCode: 13,
      report: 'Temporal property FilesConverge was violated',
      title: 'a rejection that a deploy job wrote over and no later one records again leaves the files waiting for ever',
    },
    {
      configuration: 'ReleaseFilesNpmForgotten.cfg',
      exitCode: 12,
      report: 'Invariant NoneForgotten is violated',
      title: 'beside npm, a deploy job that does not read again leaves a version approved and completed meanwhile to nobody',
    },
    {
      configuration: 'ReleaseFilesRemovedUnasked.cfg',
      exitCode: 12,
      report: 'Invariant RecordedWhole is violated',
      title: 'a run that asks only its configuration publishes a version drafted for files without them once their target is removed',
    },
    {
      configuration: 'ReleaseFilesRemovedBadge.cfg',
      exitCode: 12,
      report: 'Invariant BadgeIsNewest is violated',
      title: 'a run that does not count what npm alone released gives an older version with files the latest badge',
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
        const run = yield* modelCheck(configuration);

        assert.strictEqual(run.exitCode, exitCode, run.stdout);
        assert.include(run.stdout, report);
      });
    },
    CHECK_TIMEOUT,
  );
});
