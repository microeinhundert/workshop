import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { GitCommandFailed, GitUnavailable } from '#src/shared/model/git-failures.ts';
import { FIXABLE, FIXABLE_PRINTED, type PrintedFailure } from '#tests/helpers/printed-failures.ts';

describe('git failures', () => {
  it.each<PrintedFailure>([
    {
      failure: GitCommandFailed.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'GitCommandFailed',
    },
    {
      failure: GitUnavailable.make({
        message: 'The remote could not be reached.',
      }),
      printed: 'The remote could not be reached.',
      title: 'GitUnavailable',
    },
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
