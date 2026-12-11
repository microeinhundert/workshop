import { Array, DateTime, Duration, Option, Order, pipe } from 'effect';

import type { Claim, State } from '#src/features/claim/model/claim-records.ts';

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
 * How long before its claim's end a holder stops writing the state (`Margin` of `tooling/models/Claim.tla`): a write
 * lands within this time of the look at the clock.
 */
export const WRITE_MARGIN = Duration.minutes(5);

/**
 * How many failed attempts park a task for the owner.
 */
export const PARKING_FAILURES = 2;

/**
 * Whether the state holds as many failures as park a task: the count is what decisions read, together with the label
 * `ready-for-human`, never the state's own `parked` flag.
 */
export const hasFailedEnough = (state: State) => {
  return state.failures.length >= PARKING_FAILURES;
};

/**
 * The time the claims are judged at: the later of the process's clock and the creation time of the latest claim listed,
 * so that a clock behind GitHub's never reads a time before a claim that is there.
 */
export const judgedAt = (clock: DateTime.Utc, claims: readonly Claim[]) => {
  return Array.reduce(claims, clock, (latest, claim) => {
    return DateTime.max(latest, claim.createdAt);
  });
};

/**
 * Until when a run that won with a claim holds the task: the end of that claim or of a live claim of the run with a
 * lower id, whichever is later. A claim of a sibling attempt with a higher id does not count, since it has not won yet.
 */
export const holdUntil = (standing: Standing, mine: Claim) => {
  return Array.reduce(standing.claims, expiryOf(mine), (latest, claim) => {
    if (claim.run !== mine.run || claim.id >= mine.id || !isLive(claim, standing.now)) {
      return latest;
    }

    return DateTime.max(latest, expiryOf(claim));
  });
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

          return DateTime.max(latest, expiryOf(claim));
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
