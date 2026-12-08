import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { TargetUnversioned, VersionMalformed } from '#src/features/observe/model/observe-failures.ts';
import { FIXABLE, FIXABLE_PRINTED, type PrintedFailure } from '#tests/helpers/printed-failures.ts';

describe('Observe failures', () => {
  it.each<PrintedFailure>([
    {
      failure: TargetUnversioned.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'TargetUnversioned',
    },
    {
      failure: VersionMalformed.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'VersionMalformed',
    },
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
