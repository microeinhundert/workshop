import { Array, ByteSize, Number } from 'effect';

import type { HostResources } from '#src/shared/model/host-capacity.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';

/**
 * One of several engine processes that share out the Automation tests:
 * which it is, from 0 on, of how many, and how many threads it may count on.
 */
export interface TestPart {
  readonly part: number;
  readonly parts: number;
  readonly threads: number;
}

/**
 * How many threads a part keeps busy: a test runs on the game thread, and
 * about half of what it waits for is work the engine spreads over the others.
 */
const THREADS_A_PART = 3;

/**
 * The memory a part takes at its most: 6.6 GiB measured, and some to spare.
 */
const MEMORY_A_PART = ByteSize.gibibytes(7);

/**
 * The memory left to the system and to what else is open.
 */
const MEMORY_KEPT = ByteSize.gibibytes(12);

/**
 * How many engine processes at once run every Automation test soonest on a machine: as many as its processor keeps
 * busy and its memory holds, since one that swaps takes longer than one part fewer, and one at the least.
 */
export const partsFor = ({ memory, threads }: HostResources) => {
  const spare = ByteSize.toNumberUnsafe(memory) - ByteSize.toNumberUnsafe(MEMORY_KEPT);
  const held = spare / ByteSize.toNumberUnsafe(MEMORY_A_PART);

  return Number.max(1, Math.floor(Number.min(threads / THREADS_A_PART, held)));
};

/**
 * How much more than its even share of the machine's threads a part may count on, since the parts wait at different
 * times. An engine starts a thread for each it counts, and all the machine's in every part slow all of them down.
 */
const SHARE = 1.5;

/**
 * Every part of so many on a machine.
 */
export const partsOf = (parts: number, { threads }: HostResources): readonly TestPart[] => {
  return Array.makeBy(parts, (part) => {
    return {
      part,
      parts,
      threads: Math.ceil((SHARE * threads) / parts),
    };
  });
};

/**
 * The folder a part writes its report into, below that of the whole.
 */
export const partReportOf = ({ automationReport }: ProjectLayout, { part }: TestPart) => {
  return `${automationReport}/part-${part + 1}`;
};
