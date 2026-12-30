import { availableParallelism } from 'node:os';

import { Config, Effect, Number } from 'effect';

/**
 * The fewest pages a suite opens at a time: a load is mostly a wait, also on a runner with two cores.
 */
const FEWEST_PAGES = 4;

/**
 * How many pages of the built site a suite opens at a time: half as many as the run has threads, since a page keeps
 * about half a thread busy. Where the root check shares the machine out, those are the ones it leaves each Vitest run.
 */
export const pagesAtOnce = Config.Int('VITEST_MAX_WORKERS').pipe(
  Config.withDefault(availableParallelism()),
  Effect.map((threads) => {
    return Number.max(FEWEST_PAGES, Math.ceil(threads / 2));
  }),
);
