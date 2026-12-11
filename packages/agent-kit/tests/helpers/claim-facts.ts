import { DateTime } from 'effect';

import type { Claim } from '#src/features/claim/model/claim-records.ts';
import { NOON } from '#tests/helpers/times.ts';

/**
 * What a case says of a claim: its id and run, how long before noon it was created and how long it is live (120 minutes
 * where it says nothing).
 */
interface ClaimFacts {
  readonly agoMinutes: number;
  readonly id: number;
  readonly run: string;
  readonly ttlMinutes?: number;
}

/**
 * The claim the facts describe.
 */
export const claimOf = (facts: ClaimFacts): Claim => {
  return {
    createdAt: DateTime.subtract(NOON, {
      minutes: facts.agoMinutes,
    }),
    id: facts.id,
    run: facts.run,
    ttlMinutes: facts.ttlMinutes ?? 120,
  };
};
