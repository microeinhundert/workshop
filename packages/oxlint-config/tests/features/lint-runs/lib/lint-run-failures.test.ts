import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { LintRunFailed } from '#src/features/lint-runs/lib/lint-run-failures.ts';

describe('LintRunFailed', () => {
  it('gives the command line its message to print as the error', () => {
    const failure = LintRunFailed.make({
      message: 'oxlint stopped with exit code 2',
    });

    assert.strictEqual(failure[CliError.userMessage], 'oxlint stopped with exit code 2');
  });

  it('prints what the wrapped error says after its message', () => {
    const failure = LintRunFailed.make({
      cause: new Error('spawn npx ENOENT'),
      message: 'the tool could not be started',
    });

    assert.strictEqual(CliError.getUserMessage(failure), 'the tool could not be started: spawn npx ENOENT');
  });
});
