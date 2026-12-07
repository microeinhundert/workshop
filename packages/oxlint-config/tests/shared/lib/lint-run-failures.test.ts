import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { LintRunFailed } from '#src/shared/lib/lint-run-failures.ts';

describe('LintRunFailed', () => {
  it('gives the command line its message to print as the error', () => {
    const failure = LintRunFailed.make({
      message: 'oxlint stopped with exit code 2',
    });

    assert.strictEqual(failure[CliError.userMessage], 'oxlint stopped with exit code 2');
  });

  it('gives no message to print when it wraps an error, so the wrapped error is reported with it', () => {
    const failure = LintRunFailed.make({
      cause: new Error('spawn npx ENOENT'),
      message: 'the tool could not be started',
    });

    assert.isUndefined(CliError.getUserMessage(failure));
  });
});
