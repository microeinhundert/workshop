import { Array, Duration, Number } from 'effect';

/**
 * The CPU time of the reference run (`tests/fixtures/spawned/reference-work.mjs`: Node's start and the load of Effect's
 * core from its compile cache, which is most of what a hook does, with no code of the kit) on an idle machine: its
 * fastest of eleven runs was 69.7 to 79.3 ms in six runs of the suite's measurement on a 4-core cloud container.
 */
export const REFERENCE_IDLE = Duration.millis(70);

/**
 * The fastest of the given durations.
 */
export const fastest = (durations: readonly Duration.Duration[]) => {
  return Array.reduce(durations, Duration.infinity, Duration.min);
};

/**
 * How much the machine inflates the CPU time of loading modules as the reference shows it: the fastest reference run
 * over its idle time, and never below one, so that an idle machine is held to the plain budget.
 */
export const loadFactor = (reference: readonly Duration.Duration[]) => {
  return Number.max(1, Duration.toMillis(fastest(reference)) / Duration.toMillis(REFERENCE_IDLE));
};

/**
 * The budget of a case grown by the load factor of the given reference runs.
 */
export const heldBudget = (budget: Duration.Duration, reference: readonly Duration.Duration[]) => {
  return Duration.times(budget, loadFactor(reference));
};
