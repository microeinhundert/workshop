import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { ChangelogUnreadable } from '#src/features/workspaces/model/workspace-failures.ts';
import { FIXABLE, FIXABLE_PRINTED, type PrintedFailure } from '#tests/helpers/printed-failures.ts';

describe('Workspace failures', () => {
  it.each<PrintedFailure>([
    {
      failure: ChangelogUnreadable.make(FIXABLE),
      printed: FIXABLE_PRINTED,
      title: 'ChangelogUnreadable',
    },
  ])('prints $title as the command line shows it', ({ failure, printed }) => {
    assert.strictEqual(failure[CliError.userMessage], printed);
  });
});
