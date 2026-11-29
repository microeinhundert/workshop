import { assert, describe, it } from '@effect/vitest';
import { CliError } from 'effect/cli';

import { PreparationFailed, preparationFailed } from '#src/shared/model/preparation-failures.ts';

describe('Preparation failure', () => {
  it('tells a person the reason alone when the tool printed nothing but blanks', () => {
    const failure = PreparationFailed.make({
      message: 'npm install failed.',
      output: ' \n',
    });

    assert.strictEqual(failure[CliError.userMessage], 'npm install failed.');
    assert.strictEqual(preparationFailed('No checkout.')[CliError.userMessage], 'No checkout.');
  });

  it('tells a person the reason, then what the tool printed', () => {
    const failure = PreparationFailed.make({
      message: 'npm install failed.',
      output: 'ERESOLVE',
    });

    assert.strictEqual(failure[CliError.userMessage], 'npm install failed.\n\nERESOLVE');
  });
});
