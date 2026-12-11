import { Array, DateTime, type Duration, Option, Order, pipe } from 'effect';

import type { Claim } from '#src/features/claim/model/claim-records.ts';

/**
 * The claims on an issue and the clock, which every decision reads.
 */
interface Standing {
  readonly claims: readonly Claim[];
  readonly now: DateTime.Utc;
}

/**
 * What a run asks after it posted a claim: its run and the id of the claim it posted.
 */
interface ClaimDecision extends Standing {
  readonly mineId: number;
  readonly run: string;
}

/**
 * What a run asks before it writes the state: its run and how long before its claims' end it stops writing.
 */
interface WriteDecision extends Standing {
  readonly margin: Duration.Duration;
  readonly run: string;
}

/**
 * The run that holds the task and until when.
 */
export interface Holding {
  readonly run: string;
  readonly until: DateTime.Utc;
}

/**
 * When a claim ends: its start plus the time it is live.
 */
export const expiryOf = (claim: Claim): DateTime.Utc => {
  return DateTime.add(claim.createdAt, {
    minutes: claim.ttlMinutes,
  });
};

/**
 * Whether the claim is live: the clock has not reached its end.
 */
export const isLive = (claim: Claim, now: DateTime.Utc) => {
  return DateTime.isLessThan(now, expiryOf(claim));
};

/**
 * The live claims of a list.
 */
export const liveClaims = (claims: readonly Claim[], now: DateTime.Utc) => {
  return Array.filter(claims, (claim) => {
    return isLive(claim, now);
  });
};

/**
 * Whether the claim wins at the clock: it is live and every live claim with a lower id is its run's own.
 */
const isWinning = (standing: Standing, claim: Claim) => {
  return (
    isLive(claim, standing.now) &&
    Array.every(liveClaims(standing.claims, standing.now), (other) => {
      return other.id >= claim.id || other.run === claim.run;
    })
  );
};

/**
 * The later of two times.
 */
const later = (left: DateTime.Utc, right: DateTime.Utc) => {
  if (DateTime.isGreaterThan(right, left)) {
    return right;
  }

  return left;
};

/**
 * The claims in the order of their ids.
 */
const claimOrder = Order.mapInput(Order.Number, (claim: Claim) => {
  return claim.id;
});

/**
 * The run that holds the task and until when: the run of the live claim with the lowest id, holding until the latest
 * end among its claims that win, none where no claim is live.
 */
export const holdingOf = (claims: readonly Claim[], now: DateTime.Utc): Option.Option<Holding> => {
  const standing = {
    claims,
    now,
  };

  return pipe(
    liveClaims(claims, now),
    Array.sort(claimOrder),
    Array.head,
    Option.map((lowest) => {
      return {
        run: lowest.run,
        until: Array.reduce(claims, expiryOf(lowest), (latest, claim) => {
          if (claim.run !== lowest.run || !isWinning(standing, claim)) {
            return latest;
          }

          return later(latest, expiryOf(claim));
        }),
      };
    }),
  );
};

/**
 * The run that holds the task, none where no claim is live.
 */
export const holderOf = (claims: readonly Claim[], now: DateTime.Utc) => {
  return Option.map(holdingOf(claims, now), (holding) => {
    return holding.run;
  });
};

/**
 * Whether a run that posted the claim `mineId` holds the task: its claim is live and every live claim with a lower id
 * is its own.
 */
export const decideClaim = (decision: ClaimDecision) => {
  const mine = Array.findFirst(decision.claims, (claim) => {
    return claim.id === decision.mineId;
  });

  return Option.exists(mine, (claim) => {
    return claim.run === decision.run && isWinning(decision, claim);
  });
};

/**
 * Whether a run may write the state of the task: it holds the task, and its winning claims end more than `margin` from
 * now.
 */
export const mayWrite = (decision: WriteDecision) => {
  return Option.exists(holdingOf(decision.claims, decision.now), (holding) => {
    return holding.run === decision.run && DateTime.isLessThan(DateTime.addDuration(decision.now, decision.margin), holding.until);
  });
};
