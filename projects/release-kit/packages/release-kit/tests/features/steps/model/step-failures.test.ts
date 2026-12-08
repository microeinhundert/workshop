import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { ArtifactMissing, ReleaseConflict, TagConflict, VersionConflict } from '#src/features/steps/model/step-failures.ts';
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
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
