import { assert, describe, it } from '@effect/vitest';

import { readingStopped } from '#src/features/worktree/lib/main-checkout-unfinished-readings.ts';

describe('Why a reading stopped', () => {
  it('is a line too deep where the engine threw a limit of its own, and holds what it threw', () => {
    const thrown = new RangeError('Maximum call stack size exceeded');

    const failure = readingStopped(thrown);

    assert.deepStrictEqual([failure._tag, failure.problem], ['LineTooDeep', 'RangeError: Maximum call stack size exceeded']);
    assert.strictEqual(failure.cause, thrown);
  });

  it('is a failed read for any other error, a defect of the parser, and holds what was thrown', () => {
    const thrown = new TypeError('x is not a function');

    const failure = readingStopped(thrown);

    assert.deepStrictEqual([failure._tag, failure.problem], ['LineReadFailed', 'TypeError: x is not a function']);
    assert.strictEqual(failure.cause, thrown);
  });
});
