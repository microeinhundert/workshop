import { type Location, type Meter, unboundedMeter } from '@microeinhundert/harness-kit-shell-syntax';
import { Effect, Option } from 'effect';

import type { LineScope } from '#src/features/worktree/lib/main-checkout-reaching.ts';
import { lineDecision } from '#src/features/worktree/lib/main-checkout-readings.ts';
import type { MainCheckoutCommandsOptions } from '#src/features/worktree/model/main-checkout-commands-options.ts';
import type { Checkouts } from '#src/features/worktree/model/main-checkout-commands.ts';
import { type LineReading, screenedReadings } from '#src/shared/model/screened-commands.ts';
import { denial } from '#tests/helpers/main-checkout-world.ts';

/**
 * The checkouts of a repository that is not on disk, whose folders resolve to themselves.
 */
const CHECKOUTS: Checkouts = {
  mainRoot: '/repo',
  worktree: '/repo/.claude/worktrees/agent',
  worktrees: ['/repo/.claude/worktrees/agent'],
};

/**
 * Where the lines start: in the worktree.
 */
export const START: Location = {
  cwd: CHECKOUTS.worktree,
  environment: {},
};

/**
 * The options that let through what the Policy cannot judge, as they are by default.
 */
export const ALLOWING: MainCheckoutCommandsOptions = {
  decision: 'deny',
  paths: 'ignore',
  unknown: 'allow',
};

/**
 * The options that refuse what the Policy cannot judge.
 */
export const REFUSING: MainCheckoutCommandsOptions = {
  ...ALLOWING,
  unknown: 'refuse',
};

/**
 * How a line is judged under the given options, taking its work from the given meter, or whatever it costs.
 */
export const judging = (options: MainCheckoutCommandsOptions, meter: Meter = unboundedMeter()): LineScope => {
  return {
    checkouts: CHECKOUTS,
    meter,
    options,
  };
};

/**
 * The reading of a line as it is written, run from the worktree.
 */
export const reading = (line: string): LineReading => {
  return screenedReadings(line, START, unboundedMeter()).written;
};

/**
 * The reason the Policy refuses the readings of a line with.
 */
export const refusal = Effect.fnUntraced(function* (readings: readonly LineReading[], scope: LineScope) {
  const decision = yield* lineDecision(readings, scope);

  return Option.getOrThrow(denial(decision)).reason;
});

/**
 * The reasons the Policy refuses the readings of a line with, under both values of `unknown`.
 */
export const refusals = (readings: readonly LineReading[]) => {
  return Effect.forEach(
    [ALLOWING, REFUSING],
    (options) => {
      return refusal(readings, judging(options));
    },
    {
      concurrency: 1,
    },
  );
};
