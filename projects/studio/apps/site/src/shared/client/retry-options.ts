import type { Command, Query } from '@effect/ui';
import { Array } from 'effect';

/**
 * How runs of a retry are scheduled: one after the other.
 */
const QUEUE: Command.Mode = 'queue';

/**
 * The options of a retry command, the "Try again" of a failed load: its body does nothing, and its run marks the
 * entries it names from its args stale, which refetches each watched one.
 */
export const retryOptions = <const In extends Command.ArgsInput>(args: In, entries: (args: Command.ArgsOf<In>) => readonly Query.Target[]) => {
  return {
    args,
    invalidates: entries,
    mode: QUEUE,
  };
};

/**
 * What a retry needs of the result it loads again: whether a load of it is on its way.
 */
interface RetriedResult {
  readonly waiting: boolean;
}

/**
 * Whether a "Try again" loads the results again: not while a load of any of them is on its way, which a second run
 * would only queue behind.
 */
export const isRetryable = (...results: readonly RetriedResult[]) => {
  return !Array.some(results, ({ waiting }) => {
    return waiting;
  });
};
