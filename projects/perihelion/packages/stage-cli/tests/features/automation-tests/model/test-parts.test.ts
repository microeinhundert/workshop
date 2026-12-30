import { assert, describe, it } from '@effect/vitest';
import { ByteSize } from 'effect';

import { partsFor, partsOf } from '#src/features/automation-tests/model/test-parts.ts';

describe('The parts of the Automation tests', () => {
  it.each([
    {
      machine: 'one with threads to spare, by its memory',
      memory: ByteSize.gibibytes(60),
      parts: 6,
      threads: 32,
    },
    {
      machine: 'one with memory to spare, by its threads',
      memory: ByteSize.gibibytes(96),
      parts: 4,
      threads: 12,
    },
    {
      machine: 'one that holds a single engine',
      memory: ByteSize.gibibytes(8),
      parts: 1,
      threads: 8,
    },
  ])('are as many as the machine holds: $machine', ({ memory, parts, threads }) => {
    assert.strictEqual(
      partsFor({
        memory,
        threads,
      }),
      parts,
    );
  });

  it('are numbered from 0 on, each with half as many threads again as its even share', () => {
    assert.deepStrictEqual(
      partsOf(2, {
        memory: ByteSize.gibibytes(32),
        threads: 12,
      }),
      [
        {
          part: 0,
          parts: 2,
          threads: 9,
        },
        {
          part: 1,
          parts: 2,
          threads: 9,
        },
      ],
    );
  });
});
