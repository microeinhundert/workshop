import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { ArtifactMismatch, ArtifactMissing, PublishMissing, ReleaseConflict, TagConflict, VersionConflict } from '#src/features/steps/model/step-failures.ts';
import { FIXABLE, FIXABLE_PRINTED, type PrintedFailure } from '#tests/helpers/printed-failures.ts';

describe('Step failures', () => {
  it.each<PrintedFailure>([
    {
      failure: TagConflict.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'TagConflict',
    },
    {
      failure: VersionConflict.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'VersionConflict',
    },
    {
      failure: ReleaseConflict.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'ReleaseConflict',
    },
    {
      failure: ArtifactMissing.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'ArtifactMissing',
    },
    {
      failure: ArtifactMismatch.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'ArtifactMismatch',
    },
    {
      failure: PublishMissing.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'PublishMissing',
    },
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
