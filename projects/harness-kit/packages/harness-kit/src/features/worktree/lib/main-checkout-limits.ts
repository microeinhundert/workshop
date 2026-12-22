import { limitReached, type Meter, type ParseStop } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Effect, Option, Record } from 'effect';

import type { LineScope } from '#src/features/worktree/lib/main-checkout-reaching.ts';
import { type ReadingBound, Unjudged, unjudgedDecision } from '#src/features/worktree/model/main-checkout-unjudged.ts';
import type { LineReading } from '#src/shared/model/screened-commands.ts';

/**
 * How a line went past a bound, for the debug log: which bound, what was being done then, and the error the engine
 * threw, where that is what the line met.
 */
interface LimitMet {
  readonly bound: ReadingBound;
  readonly during: string;
  readonly problem: Option.Option<string>;
}

/**
 * The bound of the meter a line reached, if it did.
 */
export const meterLimit = (meter: Meter) => {
  return Option.map(limitReached(meter), ({ bound, during }): LimitMet => {
    return {
      bound,
      during,
      problem: Option.none(),
    };
  });
};

/**
 * What the engine could not hold of a line, given the error it threw and what was being done then.
 */
export const engineLimitMet = (problem: string, during: string): LimitMet => {
  return {
    bound: 'nesting',
    during,
    problem: Option.some(problem),
  };
};

/**
 * The limit of the engine the parse of a line, or of a script it runs, stopped on, if one did.
 */
export const parseLimit = (stops: readonly ParseStop[]) => {
  return Option.map(
    Array.findFirst(stops, ({ kind }) => {
      return kind === 'limit';
    }),
    ({ problem }) => {
      return engineLimitMet(problem, 'parsing');
    },
  );
};

/**
 * The refusal of a line past a bound, which the debug log explains.
 */
export const limitRefusal = (reading: LineReading, { bound, during, problem }: LimitMet, { checkouts, options }: LineScope) => {
  const refusal = unjudgedDecision(
    options.decision,
    Unjudged.Limit({
      bound,
      worktree: checkouts.worktree,
    }),
  );

  return Effect.logDebug('main_checkout_reading_limited').pipe(
    Effect.annotateLogs({
      bound,
      during,
      reading: reading.name,
      ...Record.getSomes({
        problem,
      }),
    }),
    Effect.as(Option.some(refusal)),
  );
};
