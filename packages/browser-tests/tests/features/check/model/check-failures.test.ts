import { assert, describe, it } from '@effect/vitest';
import { Runtime } from 'effect';

import { ChecksFailed } from '#src/features/check/model/check-failures.ts';

describe('ChecksFailed', () => {
  it('ends the process with the exit code of Playwright, without the runtime reporting it again', () => {
    const failure = ChecksFailed.make({
      exitCode: 1,
      message: 'Playwright ended the checks with exit code 1',
    });

    assert.strictEqual(failure[Runtime.errorExitCode], 1);
    assert.isFalse(failure[Runtime.errorReported]);
  });
});
