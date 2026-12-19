import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { AssetAlreadyExists, GitHubAnswerBroken, GitHubRequestFailed, GitHubUnavailable, GitHubUnreadable, TagAlreadyExists } from '#src/shared/model/github-failures.ts';
import { FIXABLE, FIXABLE_PRINTED, type PrintedFailure } from '#tests/helpers/printed-failures.ts';

describe('GitHub failures', () => {
  it.each<PrintedFailure>([
    {
      failure: GitHubRequestFailed.make({
        ...FIXABLE,
        reason: GitHubUnreadable.make({}),
      }),
      printed: FIXABLE_PRINTED,
      title: 'GitHubRequestFailed',
    },
    {
      failure: TagAlreadyExists.make({
        tag: 'widgets@1.3.0',
      }),
      printed: 'The tag widgets@1.3.0 already exists.',
      title: 'TagAlreadyExists',
    },
    {
      failure: AssetAlreadyExists.make({
        asset: 'acme-widgets-1.3.0.tgz',
      }),
      printed: 'The release asset acme-widgets-1.3.0.tgz already exists.',
      title: 'AssetAlreadyExists',
    },
    {
      failure: GitHubUnavailable.make({
        message: 'The remote could not be reached.',
      }),
      printed: 'The remote could not be reached.',
      title: 'GitHubUnavailable',
    },
    {
      failure: GitHubAnswerBroken.make({
        message: 'GitHub broke off its answer.',
      }),
      printed: 'GitHub broke off its answer.',
      title: 'GitHubAnswerBroken',
    },
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
