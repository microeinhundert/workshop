import { assert, describe, it } from '@effect/vitest';

import { causeProblem } from '#src/features/hook/model/cause-problem.ts';

describe('Cause problem', () => {
  it('names an error by its name and message', () => {
    assert.strictEqual(causeProblem(new RangeError('out of range')), 'RangeError: out of range');
  });

  it('formats a value that is not an error', () => {
    assert.strictEqual(
      causeProblem({
        status: 503,
      }),
      '{"status":503}',
    );
  });
});
