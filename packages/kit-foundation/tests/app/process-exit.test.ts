import { assert, describe, it } from '@effect/vitest';
import { Array, Exit, MutableRef, Runtime } from 'effect';

import { exitingTeardown } from '#src/app/process-exit.ts';

describe('Exiting teardown', () => {
  it.each([
    {
      case: 'a success',
      code: 0,
      exit: Exit.void,
    },
    {
      case: 'a failure',
      code: 1,
      exit: Exit.fail('refused'),
    },
  ])('ends the process after $case with the code its teardown gives, which its caller hears right before the end', ({ code, exit }) => {
    const events = MutableRef.make<readonly string[]>([]);

    exitingTeardown(Runtime.defaultTeardown, (endCode, beforeExit) => {
      MutableRef.update(events, Array.append(`waits to end with ${endCode}`));
      beforeExit?.();
      MutableRef.update(events, Array.append(`ends with ${endCode}`));
    })(exit, (reportedCode) => {
      MutableRef.update(events, Array.append(`reports ${reportedCode}`));
    });

    assert.deepStrictEqual(MutableRef.get(events), [`waits to end with ${code}`, `reports ${code}`, `ends with ${code}`]);
  });
});
