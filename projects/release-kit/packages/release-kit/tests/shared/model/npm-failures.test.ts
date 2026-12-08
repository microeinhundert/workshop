import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { NpmCommandFailed, NpmUnavailable, VersionAlreadyExists } from '#src/shared/model/npm-failures.ts';
import { FIXABLE, FIXABLE_PRINTED, type PrintedFailure } from '#tests/helpers/printed-failures.ts';

describe('npm failures', () => {
  it.each<PrintedFailure>([
    {
      failure: NpmCommandFailed.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'NpmCommandFailed',
    },
    {
      failure: VersionAlreadyExists.make({
        packageName: '@acme/widgets',
        version: '1.3.0',
      }),
      printed: '@acme/widgets@1.3.0 is already on the registry.',
      title: 'VersionAlreadyExists',
    },
    {
      failure: NpmUnavailable.make({
        message: 'The remote could not be reached.',
      }),
      printed: 'The remote could not be reached.',
      title: 'NpmUnavailable',
    },
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
