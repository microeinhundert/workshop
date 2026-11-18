import { Clock, DateTime, Effect } from 'effect';

import type { TimeSource } from '@/shared/model/ports';

/**
 * Wall-clock time backed by Effect's Clock.
 * Going through `Clock` lets tests drive time with `TestClock`.
 */
export const systemTime: TimeSource = {
  millis: Clock.currentTimeMillis,
  sleep: (milliseconds) => {
    return Effect.sleep(milliseconds);
  },
  timestamp: Effect.map(DateTime.now, DateTime.formatIso),
};
