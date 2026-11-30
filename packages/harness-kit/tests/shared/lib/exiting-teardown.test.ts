import { assert, describe, it } from '@effect/vitest';
import { Array, Exit, MutableRef } from 'effect';

import { exitingTeardown } from '#src/shared/lib/exiting-teardown.ts';
import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

describe('Exiting teardown', () => {
  it.each([
    {
      case: 'a success',
      code: 0,
      exit: Exit.void,
    },
    {
      case: 'a failure',
      code: 2,
      exit: Exit.fail('refused'),
    },
  ])('ends the process after $case with the code its teardown gives', ({ code, exit }) => {
    const reported = MutableRef.make<readonly number[]>([]);
    const ended = MutableRef.make<readonly number[]>([]);

    exitingTeardown(failClosedTeardown, (endCode) => {
      MutableRef.update(ended, Array.append(endCode));
    })(exit, (reportedCode) => {
      MutableRef.update(reported, Array.append(reportedCode));
    });

    assert.deepStrictEqual([MutableRef.get(reported), MutableRef.get(ended)], [[code], [code]]);
  });
});
