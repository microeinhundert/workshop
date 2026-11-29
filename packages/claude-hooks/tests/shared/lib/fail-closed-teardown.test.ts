import { assert, describe, it } from '@effect/vitest';
import { Exit, MutableRef } from 'effect';

import { failClosedTeardown } from '#src/shared/lib/fail-closed-teardown.ts';

/**
 * The exit code the teardown chooses for an outcome.
 */
const exitCodeOf = (exit: Exit.Exit<unknown, unknown>) => {
  const code = MutableRef.make(-1);

  failClosedTeardown(exit, (chosen) => {
    MutableRef.set(code, chosen);
  });

  return MutableRef.get(code);
};

describe('Fail-closed teardown', () => {
  it.each([
    {
      exit: Exit.succeed('npm run check'),
      expected: 0,
      outcome: 'success',
    },
    {
      exit: Exit.fail('refused'),
      expected: 2,
      outcome: 'failure',
    },
    {
      exit: Exit.die('crashed'),
      expected: 2,
      outcome: 'defect',
    },
    {
      exit: Exit.interrupt(1),
      expected: 2,
      outcome: 'interruption',
    },
  ])('exits with $expected on $outcome', ({ exit, expected }) => {
    const code = exitCodeOf(exit);

    assert.strictEqual(code, expected);
  });
});
