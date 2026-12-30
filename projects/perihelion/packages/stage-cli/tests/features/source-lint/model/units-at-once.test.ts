import { assert, describe, it } from '@effect/vitest';
import { ByteSize } from 'effect';

import { unitsAtOnce } from '#src/features/source-lint/model/units-at-once.ts';

describe('unitsAtOnce', () => {
  it.each([
    {
      expected: 8,
      machine: 'a Mac with 12 cores',
      memory: 32,
      threads: 12,
    },
    {
      expected: 21,
      machine: 'a machine with 32 threads and memory for all',
      memory: 60,
      threads: 32,
    },
    {
      expected: 2,
      machine: 'one whose memory holds fewer',
      memory: 16,
      threads: 32,
    },
    {
      expected: 1,
      machine: 'one with less memory than is kept free',
      memory: 8,
      threads: 8,
    },
  ])('is $expected on $machine', ({ expected, memory, threads }) => {
    const units = unitsAtOnce({
      memory: ByteSize.gibibytes(memory),
      threads,
    });

    assert.strictEqual(units, expected);
  });
});
