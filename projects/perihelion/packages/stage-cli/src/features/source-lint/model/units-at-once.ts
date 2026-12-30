import { ByteSize, Number } from 'effect';

import type { HostResources } from '#src/shared/model/host-capacity.ts';

/**
 * The share of a machine's threads that analyse a translation unit each: the
 * performance cores of an M2 Max, 8 of its 12, and most of them on one with two threads a core.
 */
const SHARE_OF_THREADS = 2 / 3;

/**
 * The memory a clang-tidy takes at its most: 1.8 GiB measured.
 */
const MEMORY_A_UNIT = ByteSize.gibibytes(2);

/**
 * The memory left to the system and to what else is open.
 */
const MEMORY_KEPT = ByteSize.gibibytes(12);

/**
 * How many translation units clang-tidy analyses at once on a machine: as many as
 * its processor keeps busy and its memory holds, and one at the least.
 */
export const unitsAtOnce = ({ memory, threads }: HostResources) => {
  const spare = ByteSize.toNumberUnsafe(memory) - ByteSize.toNumberUnsafe(MEMORY_KEPT);

  return Number.max(1, Math.floor(Number.min(threads * SHARE_OF_THREADS, spare / ByteSize.toNumberUnsafe(MEMORY_A_UNIT))));
};
